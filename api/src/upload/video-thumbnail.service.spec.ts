import { VideoThumbnailService } from './video-thumbnail.service';
import { execFileSync } from 'child_process';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

describe('Video thumbnails', () => {
  const originalFetch = global.fetch;
  const url = 'https://media.example/storage/v1/object/public/treinos/exercicios/video.mp4';
  const setup = () => {
    const uploadFile = jest.fn().mockResolvedValue('thumbnail');
    const service = new VideoThumbnailService({ get: (key: string) => key === 'SUPABASE_URL' ? 'https://media.example' : undefined } as any, { uploadFile } as any);
    return { service, uploadFile };
  };
  const settled = async (service: VideoThumbnailService) => {
    for (let i = 0; i < 300 && (service as any).active; i++) await new Promise(r => setTimeout(r, 20));
    expect((service as any).active).toBe(false);
  };
  afterEach(() => { global.fetch = originalFetch; });
  it('rejects arbitrary hosts, credentials, buckets and playlists', () => {
    const { service } = setup();
    for (const source of ['http://127.0.0.1/test.mp4', url.replace('media.example', 'evil.example'), url.replace('/treinos/', '/private/'), url.replace('.mp4', '.m3u8'), url.replace('https://', 'https://user:pass@')]) expect(() => service.source(source)).toThrow();
    expect(service.source(url + '?x=1#t=1')).toBe(url);
  });
  it('reuses an existing derived image and deduplicates concurrent requests', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(null, { status: 200, headers: { 'content-type': 'image/jpeg' } }));
    const { service, uploadFile } = setup();
    service.request(url); service.request(url);
    await settled(service);
    expect(service.request(url).status).toBe('ready');
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(uploadFile).not.toHaveBeenCalled();
  });
  it('extracts a real JPEG from a video and saves only the derived object', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'fit-thumb-test-'));
    try {
      const input = join(dir, 'sample.mp4');
      execFileSync(require('ffmpeg-static'), ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=yellow:s=160x90:d=1', '-pix_fmt', 'yuv420p', input]);
      const data = await fs.readFile(input);
      global.fetch = jest.fn().mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response(data));
      const { service, uploadFile } = setup();
      service.request(url);
      await settled(service);
      expect(service.request(url).status).toBe('ready');
      const [bucket, path, image, mime, bytes] = uploadFile.mock.calls[0];
      expect(bucket).toBe('treinos'); expect(path).toMatch(/^thumbnails\/v1\/[a-f0-9]{64}\.jpg$/);
      expect(image[0]).toBe(0xff); expect(image[1]).toBe(0xd8);
      expect(bytes).toBe(image.length); expect(mime).toBe('image/jpeg');
    } finally { await fs.rm(dir, { recursive: true, force: true }); }
  }, 15000);
  it('fails safely for oversized input and keeps a cooldown', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(new Response('x', { headers: { 'content-length': String(3 * 1024 ** 3) } }));
    const { service, uploadFile } = setup();
    service.request(url); await settled(service);
    expect(service.request(url).status).toBe('unavailable');
    expect(uploadFile).not.toHaveBeenCalled(); expect(global.fetch).toHaveBeenCalledTimes(2);
  });
  it('uses the uploaded file without fetching and preserves successful video uploads on thumbnail failure', async () => {
    global.fetch = jest.fn();
    const { service, uploadFile } = setup();
    const extract = jest.spyOn(service as any, 'extract').mockResolvedValue(Buffer.from([0xff, 0xd8]));
    await service.fromUpload('local-video.mp4', url);
    expect(extract).toHaveBeenCalledWith('local-video.mp4', expect.any(String));
    expect(global.fetch).not.toHaveBeenCalled();
    expect(service.request(url).status).toBe('ready');
    uploadFile.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(service.fromUpload('local-video.mp4', url.replace('video.mp4', 'other.mp4'))).resolves.toEqual({ status: 'unavailable' });
    expect((service as any).active).toBe(false);
  });
  it('never generates media from a user lookup when the cover is missing', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response(null, { status: 404 }));
    const { service, uploadFile } = setup();
    const extract = jest.spyOn(service as any, 'extract');
    expect(await service.lookup(url)).toEqual({ status: 'unavailable' });
    expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining('/thumbnails/v1/'), expect.objectContaining({ method: 'HEAD' }));
    expect(uploadFile).not.toHaveBeenCalled(); expect(extract).not.toHaveBeenCalled();
    expect((service as any).queue).toHaveLength(0);
  });
  it('does not skip new upload covers while an older video is processing', async () => {
    const { service, uploadFile } = setup();
    (service as any).active = true;
    jest.spyOn(service as any, 'extract').mockResolvedValue(Buffer.from([0xff, 0xd8]));
    expect((await service.fromUpload('local.mp4', url)).status).toBe('ready');
    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect((service as any).active).toBe(true);
  });
});
