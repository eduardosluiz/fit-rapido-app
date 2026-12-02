import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { promises as fs, createWriteStream } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import { SupabaseService } from '../common/supabase.service';

type Preview = { status: 'pending' | 'ready' | 'unavailable'; url?: string };
const run = promisify(execFile);
const MAX_BYTES = 2 * 1024 * 1024 * 1024;

@Injectable()
export class VideoThumbnailService {
  private readonly logger = new Logger(VideoThumbnailService.name);
  private jobs = new Map<string, { result: Preview; expires: number }>();
  private active = false;
  private uploadTail: Promise<void> = Promise.resolve();
  private queue: { video: string; key: string }[] = [];
  constructor(private config: ConfigService, private storage: SupabaseService) {}

  private async extract(input: string, output: string) {
    const ffmpeg = this.config.get<string>('FFMPEG_PATH') || require('ffmpeg-static');
    for (const position of ['0.5', '0']) {
      await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-threads', '1',
        '-protocol_whitelist', 'file,pipe', '-ss', position, '-i', input, '-an', '-frames:v', '1',
        '-vf', 'scale=640:-2', '-q:v', '3', output], { timeout: 20000, maxBuffer: 128 * 1024 });
      if ((await fs.stat(output).catch(() => null))?.size) return fs.readFile(output);
    }
    throw new Error('Nenhum frame disponível');
  }

  // Reuse the upload's local file instead of downloading a potentially 2 GB video again.
  async fromUpload(input: string, raw: string): Promise<Preview> {
    let release!: () => void;
    const previous = this.uploadTail;
    this.uploadTail = new Promise<void>(resolve => { release = resolve; });
    await previous;
    let dir: string | undefined;
    try {
      const video = this.source(raw);
      const key = createHash('sha256').update(video).digest('hex');
      dir = await fs.mkdtemp(join(tmpdir(), 'fit-thumb-'));
      const image = await this.extract(input, join(dir, 'frame.jpg'));
      const url = await this.storage.uploadFile('treinos', `thumbnails/v1/${key}.jpg`, image, 'image/jpeg', image.length);
      if (this.jobs.size < 1000 || this.jobs.has(key)) {
        this.jobs.set(key, { result: { status: 'ready', url }, expires: Date.now() + 86400_000 });
      }
      return { status: 'ready', url };
    } catch {
      this.logger.warn('Upload preservado; a capa precisa de nova tentativa no admin.');
      return { status: 'unavailable' };
    } finally {
      try { if (dir) await this.cleanup(dir); }
      finally { release(); }
    }
  }

  private async cleanup(dir: string) {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {
      this.logger.warn('Não foi possível remover um arquivo temporário de miniatura.');
    });
  }

  // Only our public Storage files; no arbitrary remote URLs, redirects or playlists.
  source(raw: string) {
    let url: URL;
    try { url = new URL(raw); } catch { throw new BadRequestException('URL de vídeo inválida'); }
    const base = new URL(this.config.get<string>('SUPABASE_URL') || 'https://invalid.local');
    if (url.origin !== base.origin || url.protocol !== 'https:' || url.username || url.password ||
        !url.pathname.startsWith('/storage/v1/object/public/treinos/') ||
        !/\.(mp4|mov|webm|mkv)$/i.test(url.pathname)) throw new BadRequestException('Vídeo não pertence ao armazenamento permitido');
    url.search = ''; url.hash = '';
    return url.href;
  }

  // Read-only lookup: ordinary users never enqueue downloads or extraction.
  async lookup(raw: string): Promise<Preview> {
    const video = this.source(raw);
    const key = createHash('sha256').update(video).digest('hex');
    const cached = this.jobs.get(key);
    if (cached && cached.expires > Date.now() && cached.result.status !== 'unavailable') return cached.result;
    const url = this.config.get<string>('SUPABASE_URL')!.replace(/\/$/, '') + '/storage/v1/object/public/treinos/thumbnails/v1/' + key + '.jpg';
    const response = await fetch(url, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (response.ok && response.headers.get('content-type')?.startsWith('image/')) {
      if (this.jobs.size < 1000 || this.jobs.has(key)) this.jobs.set(key, { result: { status: 'ready', url }, expires: Date.now() + 86400_000 });
      return { status: 'ready', url };
    }
    return { status: 'unavailable' };
  }

  async prepare(raw: string): Promise<Preview> {
    const known = await this.lookup(raw);
    if (known.status === 'ready' || known.status === 'pending') return known;
    const key = createHash('sha256').update(this.source(raw)).digest('hex');
    if (this.jobs.get(key)?.result.status === 'unavailable') this.jobs.delete(key);
    return this.request(raw);
  }

  request(raw: string): Preview {
    const video = this.source(raw);
    const key = createHash('sha256').update(video).digest('hex');
    const known = this.jobs.get(key);
    if (known && known.expires > Date.now()) return known.result;
    if (this.queue.length >= 20) return { status: 'unavailable' };
    for (const [id, job] of this.jobs) if (job.expires < Date.now()) this.jobs.delete(id);
    if (this.jobs.size >= 1000) return { status: 'unavailable' };
    this.jobs.set(key, { result: { status: 'pending' }, expires: Date.now() + 30 * 60_000 });
    this.queue.push({ video, key });
    void this.drain();
    return { status: 'pending' };
  }

  private async drain() {
    if (this.active) return;
    this.active = true;
    try {
      while (this.queue.length) {
        const { video, key } = this.queue.shift()!;
        let dir: string | undefined;
        try {
          const objectPath = `thumbnails/v1/${key}.jpg`;
          const publicUrl = `${this.config.get<string>('SUPABASE_URL')!.replace(/\/$/, '')}/storage/v1/object/public/treinos/${objectPath}`;
          const existing = await fetch(publicUrl, { method: 'HEAD', redirect: 'error', signal: AbortSignal.timeout(8000) });
          if (existing.ok && existing.headers.get('content-type')?.startsWith('image/')) {
            this.jobs.set(key, { result: { status: 'ready', url: publicUrl }, expires: Date.now() + 86400_000 });
            continue;
          }
          dir = await fs.mkdtemp(join(tmpdir(), 'fit-thumb-'));
          const input = join(dir, 'source');
          const output = join(dir, 'frame.jpg');
          const signal = AbortSignal.timeout(120_000);
          const response = await fetch(video, { redirect: 'error', signal });
          if (!response.ok || !response.body || Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('Vídeo indisponível');
          let bytes = 0;
          const limit = new Transform({ transform(chunk, _encoding, callback) {
            bytes += chunk.length;
            callback(bytes > MAX_BYTES ? new Error('Vídeo excede limite') : null, chunk);
          } });
          await pipeline(Readable.fromWeb(response.body as any), limit, createWriteStream(input), { signal });
          const image = await this.extract(input, output);
          // Unique derived object, never overwrite the original video or a manual cover.
          await this.storage.uploadFile('treinos', objectPath, image, 'image/jpeg', image.length);
          this.jobs.set(key, { result: { status: 'ready', url: publicUrl }, expires: Date.now() + 86400_000 });
        } catch {
          this.logger.warn('Não foi possível gerar uma capa automática; vídeo original preservado.');
          this.jobs.set(key, { result: { status: 'unavailable' }, expires: Date.now() + 5 * 60_000 });
        } finally { if (dir) await this.cleanup(dir); }
      }
    } finally { this.active = false; }
  }
}
