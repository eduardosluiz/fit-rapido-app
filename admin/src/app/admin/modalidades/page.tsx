'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '@/lib/api';
import { WorkoutDraftNotice } from '@/components/admin/WorkoutDraftNotice';
import { compareModalities, modalityPosition } from '@/lib/modalityOrder';
import { useAuth } from '@/lib/useAuth';
import { Switch } from '@/components/ui/switch';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { MediaSelectorPopover } from '@/components/admin';
import { FileUpload } from '@/components/admin/FileUpload';
import { AutomaticVideoCover } from '@/components/AutomaticVideoCover';
import { toast } from 'react-hot-toast';
import { 
  Plus, 
  Trash2, 
  Edit3, 
  Image as ImageIcon, 
  Video, 
  Calendar, 
  ChevronDown, 
  ChevronUp,
  Save,
  X,
  PlusCircle,
  LayoutGrid,
  Play,
  AlertTriangle
} from 'lucide-react';
import { useConfirm } from '@/contexts/ConfirmContext';
import '@/app/admin/admin.css';
import '@/app/admin/item-card.css';

interface VideoTreino {
  id?: string;
  is_free?: boolean;
  titulo: string;
  video_url: string;
  video_explicativo_url?: string;
  dia_semana: string;
  nivel: string;
  series?: string;
  repeticoes?: string;
  descanso?: string;
  peso?: string;
  ordem: number;
  imagem_capa_url?: string;
  substituto_id_1?: string;
  substituto_1_info?: {
    series?: string;
    repeticoes?: string;
    descanso?: string;
    peso?: string;
    imagem_capa_url?: string;
    video_explicativo_url?: string;
  };
  substituto_id_2?: string;
  substituto_2_info?: {
    series?: string;
    repeticoes?: string;
    descanso?: string;
    peso?: string;
    imagem_capa_url?: string;
    video_explicativo_url?: string;
  };
  descricao_tecnica?: string;
  showSub1?: boolean;
  showSub2?: boolean;
  _isDirty?: boolean;
}

const getVideoDuplicateKey = (video: VideoTreino) => [
  video.nivel || '',
  String(video.dia_semana ?? ''),
  video.titulo.trim().normalize('NFC').toLocaleLowerCase(),
  video.video_url.trim().toLocaleLowerCase(),
].join('|');

const getDuplicateVideoIndexes = (videos: VideoTreino[]) => {
  const firstIndexByKey = new Map<string, number>();
  const duplicateIndexes = new Set<number>();

  videos.forEach((video, index) => {
    if (!video.titulo.trim() || !video.video_url.trim()) return;
    const key = getVideoDuplicateKey(video);
    const firstIndex = firstIndexByKey.get(key);
    if (firstIndex === undefined) {
      firstIndexByKey.set(key, index);
      return;
    }
    duplicateIndexes.add(firstIndex);
    duplicateIndexes.add(index);
  });

  return duplicateIndexes;
};

const getPotentialDuplicateVideoIndexes = (videos: VideoTreino[]) => {
  const firstIndexByKey = new Map<string, number>();
  const duplicateIndexes = new Set<number>();

  videos.forEach((video, index) => {
    const normalizedTitle = video.titulo.trim().normalize('NFC').toLocaleLowerCase();
    if (!normalizedTitle) return;
    const key = [video.nivel || '', String(video.dia_semana ?? ''), normalizedTitle].join('|');
    const firstIndex = firstIndexByKey.get(key);
    if (firstIndex === undefined) {
      firstIndexByKey.set(key, index);
      return;
    }
    duplicateIndexes.add(firstIndex);
    duplicateIndexes.add(index);
  });

  return duplicateIndexes;
};

interface Modalidade {
  id: string;
  nome: string;
  subtitulo?: string;
  ordem_modalidade?: number;
  descricao?: string;
  imagem_url?: string;
  tem_nivelamento: boolean;
  descricao_iniciante?: string;
  descricao_intermediario?: string;
  descricao_avancado?: string;
  configuracao_dias?: Record<string, Record<string, { titulo?: string; imagem_url?: string; is_free?: boolean }>>;
  ativo: boolean;
  treinos?: any[];
  draftStatus?: string;
}

export default function ModalidadesPage() {
  const { isAuthenticated } = useAuth();
  const [modalidades, setModalidades] = useState<Modalidade[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editorState, setEditorState] = useState({ revision: 0, baseVersion: 'new', published: false });
  const newContentId = useRef<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveInFlightRef = useRef(false);
  const [expandedExerciseIndex, setExpandedExerciseIndex] = useState<number | null>(null);
  const [bibliotecaExercicios, setBibliotecaExercicios] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    iniciante: true,
    intermediario: false,
    avancado: false
  });
  const [deletedVideoIds, setDeletedVideoIds] = useState<string[]>([]);
  const [selectedNivelTab, setSelectedNivelTab] = useState<string>('iniciante');
  
  const [selectedDayByNivel, setSelectedDayByNivel] = useState<Record<string, string>>({});

  const confirm = useConfirm();

  const selectDay = (nivel: string, dia: string) => {
    setSelectedDayByNivel(prev => ({ ...prev, [nivel]: dia }));
  };

  const getDayConfigKey = (nivel: string) => formData.tem_nivelamento ? nivel : 'geral';

  const updateDayConfig = (nivel: string, dia: string, field: 'titulo' | 'imagem_url' | 'is_free', value: string | boolean) => {
    const levelKey = getDayConfigKey(nivel);
    setFormData(prev => ({
      ...prev,
      configuracao_dias: {
        ...prev.configuracao_dias,
        [levelKey]: {
          ...(prev.configuracao_dias[levelKey] || {}),
          [dia]: {
            ...(prev.configuracao_dias[levelKey]?.[dia] || {}),
            [field]: value,
          },
        },
      },
    }));
  };

  const getDiaNome = (dia: string) => {
    const dias: Record<string, string> = {
      '': 'Conteúdo Geral / Sem Dia Definido',
      '0': 'TREINO 1 (Segunda)',
      '1': 'TREINO 2 (Terça)',
      '2': 'TREINO 3 (Quarta)',
      '3': 'TREINO 4 (Quinta)',
      '4': 'TREINO 5 (Sexta)',
      '5': 'TREINO 6 (Sábado)',
      '6': 'TREINO 7 (Domingo)'
    };
    return dias[dia] || 'Outro';
  };
  
  const [formData, setFormData] = useState({
    nome: '',
    subtitulo: '',
    ordem_modalidade: 0,
    descricao: '',
    imagem_url: '',
    tem_nivelamento: false,
    descricao_iniciante: '',
    descricao_intermediario: '',
    descricao_avancado: '',
    configuracao_dias: {} as Record<string, Record<string, { titulo?: string; imagem_url?: string; is_free?: boolean }>>,
    ativo: true,
    videos: [] as VideoTreino[]
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [mods, biblio, drafts] = await Promise.all([
        api.getModalidadesTreinos(),
        api.getExerciciosBiblioteca({ limit: 1000 }).catch(() => ({ items: [] })),
        api.getWorkoutDrafts('modalidade')
      ]);
      const byId = new Map(drafts.map(d => [d.id, d]));
      setModalidades([
        ...mods.map((mod: any) => ({ ...mod, draftStatus: byId.has(mod.id) ? 'Edições não publicadas' : 'Publicado' })),
        ...drafts.filter(d => !mods.some((m: any) => m.id === d.id)).map(d => ({ id: d.id, nome: d.title, ativo: false, tem_nivelamento: false, draftStatus: 'Rascunho' }))
      ]);
      setBibliotecaExercicios(biblio.items || biblio || []);
      setDeletedVideoIds([]); // Limpa ao carregar
    } catch (err: any) {
      console.error('Erro ao carregar dados:', err);
      toast.error('Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated, loadData]);

  useEffect(() => {
    document.body.classList.toggle('admin-editor-active', showForm);
    return () => document.body.classList.remove('admin-editor-active');
  }, [showForm]);

  const handleAddVideo = (nivel: string = 'iniciante', dia: string = '') => {
    // Calcular a próxima ordem para este nível ou para a trilha geral
    // Usamos uma comparação mais flexível (==) para evitar problemas entre string/número
    const filteredVideos = formData.videos.filter(v => {
      const matchDia = String(v.dia_semana || '') === String(dia || '');
      if (formData.tem_nivelamento) {
        return v.nivel === nivel && matchDia;
      }
      return matchDia;
    });

    // Se não houver vídeos, a ordem é 0. Se houver, é o maior + 1.
    const nextOrder = filteredVideos.length > 0 
      ? Math.max(...filteredVideos.map(v => Number(v.ordem || 0))) + 1 
      : 0;

    setFormData(prev => ({
      ...prev,
      videos: [...prev.videos, { 
        titulo: '', 
        video_url: '', 
        video_explicativo_url: '',
        dia_semana: String(dia), 
        nivel, 
        series: '', 
        repeticoes: '', 
        descanso: '', 
        peso: '',
        ordem: nextOrder,
        substituto_id_1: '',
        substituto_id_2: '',
        descricao_tecnica: '',
        showSub1: false,
        showSub2: false,
        _isDirty: true
      }]
    }));
    setExpandedSections(prev => ({ ...prev, [nivel]: true }));
    if (dia !== '') {
      setSelectedDayByNivel(prev => ({ ...prev, [nivel]: dia }));
    }
  };

  const handleRemoveVideo = (index: number) => {
    const videoToRemove = formData.videos[index];
    if (videoToRemove.id) {
      setDeletedVideoIds(prev => [...prev, videoToRemove.id!]);
    }
    
    setFormData(prev => ({
      ...prev,
      videos: prev.videos.filter((_, i) => i !== index)
    }));
  };

  const moveVideo = (originalIndex: number, direction: 'up' | 'down') => {
    const videoToMove = formData.videos[originalIndex];
    const nivel = videoToMove.nivel;
    const dia = videoToMove.dia_semana;
    
    // 1. Pegar todos os vídeos que estão sendo exibidos no mesmo grupo
    const currentGroupVideos = formData.videos
      .map((v, i) => ({ ...v, originalIndex: i }))
      .filter(v => {
        const matchDia = String(v.dia_semana || '') === String(dia || '');
        if (formData.tem_nivelamento) {
          return v.nivel === nivel && matchDia;
        }
        return matchDia;
      })
      .sort((a, b) => {
        const ordemA = a.ordem !== undefined && a.ordem !== null ? a.ordem : 0;
        const ordemB = b.ordem !== undefined && b.ordem !== null ? b.ordem : 0;
        if (ordemA !== ordemB) return ordemA - ordemB;
        return a.originalIndex - b.originalIndex;
      });

    const fIndex = currentGroupVideos.findIndex(v => v.originalIndex === originalIndex);
    
    if (direction === 'up' && fIndex > 0) {
      const otherVideo = currentGroupVideos[fIndex - 1];
      const newVideos = [...formData.videos];
      
      const tempOrdem = newVideos[originalIndex].ordem || 0;
      const targetOrdem = newVideos[otherVideo.originalIndex].ordem || 0;
      
      newVideos[originalIndex] = { ...newVideos[originalIndex], ordem: targetOrdem };
      newVideos[otherVideo.originalIndex] = { ...newVideos[otherVideo.originalIndex], ordem: tempOrdem };
      
      if (newVideos[originalIndex].ordem === newVideos[otherVideo.originalIndex].ordem) {
        newVideos[originalIndex] = { ...newVideos[originalIndex], ordem: fIndex - 1 };
        newVideos[otherVideo.originalIndex] = { ...newVideos[otherVideo.originalIndex], ordem: fIndex };
      }
      
      setFormData(prev => ({ ...prev, videos: newVideos, _isDirty: true }));
    } else if (direction === 'down' && fIndex < currentGroupVideos.length - 1) {
      const otherVideo = currentGroupVideos[fIndex + 1];
      const newVideos = [...formData.videos];
      
      const tempOrdem = newVideos[originalIndex].ordem || 0;
      const targetOrdem = newVideos[otherVideo.originalIndex].ordem || 0;
      
      newVideos[originalIndex] = { ...newVideos[originalIndex], ordem: targetOrdem };
      newVideos[otherVideo.originalIndex] = { ...newVideos[otherVideo.originalIndex], ordem: tempOrdem };

      if (newVideos[originalIndex].ordem === newVideos[otherVideo.originalIndex].ordem) {
        newVideos[originalIndex] = { ...newVideos[originalIndex], ordem: fIndex + 1 };
        newVideos[otherVideo.originalIndex] = { ...newVideos[otherVideo.originalIndex], ordem: fIndex };
      }
      
      setFormData(prev => ({ ...prev, videos: newVideos, _isDirty: true }));
    }
  };

  const handleVideoChange = (index: number, field: keyof VideoTreino, value: string | boolean) => {
    const newVideos = [...formData.videos];
    newVideos[index] = { ...newVideos[index], [field]: value, _isDirty: true } as VideoTreino;
    setFormData(prev => ({ ...prev, videos: newVideos }));
  };

  const toggleSection = (nivel: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [nivel]: !prev[nivel]
    }));
  };

  const handleSubmit = async (e: React.FormEvent, publish = false) => {
    e.preventDefault();
    if (saveInFlightRef.current) return;
    saveInFlightRef.current = true;
    setSaveError(null);
    if (!formData.nome.trim()) {
      const message = 'Informe o nome da modalidade antes de salvar.';
      setSaveError(message);
      toast.error(message);
      saveInFlightRef.current = false;
      return;
    }

    const duplicateIndexes = getDuplicateVideoIndexes(formData.videos);
    if (publish && duplicateIndexes.size > 0) {
      const message = `Ainda existem ${duplicateIndexes.size} exercícios exatamente duplicados. Remova uma cópia de cada par antes de publicar.`;
      setSaveError(message);
      toast.error(message, { duration: 7000 });
      saveInFlightRef.current = false;
      return;
    }

    const incompleteVideo = formData.videos.find(video => {
      const hasAnyContent = Boolean(
        video.titulo.trim() ||
        video.video_url.trim() ||
        video.video_explicativo_url?.trim() ||
        video.series?.trim() ||
        video.repeticoes?.trim()
      );
      return hasAnyContent && (!video.titulo.trim() || !video.video_url.trim());
    });

    if (publish && incompleteVideo) {
      const nivelLabel = incompleteVideo.nivel === 'intermediario'
        ? 'Intermediário'
        : incompleteVideo.nivel === 'avancado' ? 'Avançado' : 'Iniciante';
      const message = `O exercício de ${nivelLabel} — ${getDiaNome(incompleteVideo.dia_semana)} precisa ter título e vídeo de execução antes de publicar.`;
      setSaveError(message);
      toast.error(message, { duration: 8000 });
      saveInFlightRef.current = false;
      return;
    }

    setSaving(true);
    try {
      const modalidadeId = editingId || (newContentId.current ||= crypto.randomUUID());
      
      const modData = {
        nome: formData.nome,
        subtitulo: formData.subtitulo,
        ordem_modalidade: Number(formData.ordem_modalidade),
        descricao: formData.descricao,
        imagem_url: formData.imagem_url,
        tem_nivelamento: formData.tem_nivelamento,
        descricao_iniciante: formData.descricao_iniciante,
        descricao_intermediario: formData.descricao_intermediario,
        descricao_avancado: formData.descricao_avancado,
        configuracao_dias: formData.configuracao_dias,
        ativo: formData.ativo
      };

      const draftVideos: any[] = [];
      {
        const currentVideos = [...formData.videos];
        
        // Agrupar por Nível e Dia para resetar as ordens de forma limpa dentro de cada sub-lista
        const grouped: Record<string, VideoTreino[]> = {};
        currentVideos.forEach(v => {
          const key = `${v.nivel}-${v.dia_semana}`;
          if (!grouped[key]) grouped[key] = [];
          grouped[key].push(v);
        });

        for (const key in grouped) {
          // Para cada grupo (ex: iniciante-segunda), atribuímos ordens sequenciais 0, 1, 2...
          // A ordem no array grouped[key] já é a ordem visual que o usuário vê.
          const subList = grouped[key].sort((a, b) => (a.ordem || 0) - (b.ordem || 0));

          for (let i = 0; i < subList.length; i++) {
            const video = subList[i];
            video.id ||= crypto.randomUUID();

            const treinoData: any = {
              id: video.id,
              titulo: video.titulo,
              video_url: video.video_url,
              video_explicativo_url: video.video_explicativo_url || null,
              modalidade_id: modalidadeId,
              dia_semana: video.dia_semana !== '' ? parseInt(video.dia_semana) : null,
              ativa: true,
              is_premium: true,
              is_free: video.is_free === true,
              tipo_treino: 'academia',
              nivel: video.nivel || 'iniciante',
              ordem: i, // USAMOS O ÍNDICE i PARA GARANTIR A POSIÇÃO ABSOLUTA
              descricao: video.series ? `${video.series} séries de ${video.repeticoes || ''}. Descanso: ${video.descanso || ''}. Carga: ${video.peso || ''}` : '',
              descricao_tecnica: video.descricao_tecnica || '',
              imagem_capa_url: video.imagem_capa_url || null,
              substituto_id_1: video.substituto_id_1 || null,
              substituto_1_info: video.substituto_1_info || null,
              substituto_id_2: video.substituto_id_2 || null,
              substituto_2_info: video.substituto_2_info || null,
              exercicios_detalhados: [
                {
                  nome: video.titulo,
                  video_url: video.video_url,
                  series: video.series ? parseInt(video.series) : 0,
                  repeticoes: video.repeticoes || '',
                  intervalo: video.descanso || '',
                  carga: video.peso || ''
                }
              ]
            };

            draftVideos.push(treinoData);
          }
        }

        // Mantém os IDs devolvidos pela API no formulário. Assim, um próximo
        // salvamento atualiza os registros em vez de criá-los novamente.
        setFormData(prev => ({ ...prev, videos: currentVideos }));
      }

      const saved = await api.saveWorkoutDraft('modalidade', modalidadeId, { content: modData, treinos: draftVideos }, editorState.revision, editorState.baseVersion);
      setEditingId(modalidadeId);
      setEditorState(saved);
      if (publish) {
        await api.publishWorkoutDraft('modalidade', modalidadeId, saved.revision);
        const published = await api.getWorkoutEditor('modalidade', modalidadeId);
        setEditorState(published);
        toast.success('Modalidade publicada no aplicativo');
      } else {
        toast.success('Rascunho salvo. O aplicativo não foi alterado.');
      }
      setDeletedVideoIds([]);
      await loadData();
    } catch (err: any) {
      const message = err.message || 'Erro ao salvar modalidade';
      setSaveError(message);
      toast.error(message, { duration: 8000 });
    } finally {
      setSaving(false);
      saveInFlightRef.current = false;
    }
  };

  const handleEdit = async (selected: Modalidade) => {
    let editor;
    try { editor = await api.getWorkoutEditor('modalidade', selected.id); }
    catch (error: any) { toast.error(error.message || 'Não foi possível abrir o editor'); return; }
    setEditorState(editor);
    const mod: Modalidade = { ...editor.payload.content, id: selected.id, treinos: editor.payload.treinos };
    setSaveError(null);
    setEditingId(mod.id);
    setDeletedVideoIds([]); // Reset
    setFormData({
      nome: mod.nome,
      subtitulo: mod.subtitulo || '',
      ordem_modalidade: mod.ordem_modalidade || 0,
      descricao: mod.descricao || '',
      imagem_url: mod.imagem_url || '',
      tem_nivelamento: mod.tem_nivelamento || false,
      descricao_iniciante: mod.descricao_iniciante || '',
      descricao_intermediario: mod.descricao_intermediario || '',
      descricao_avancado: mod.descricao_avancado || '',
      configuracao_dias: mod.configuracao_dias || {},
      ativo: mod.ativo ?? true,
      videos: mod.treinos?.map((t, index) => ({
        id: t.id,
        is_free: t.is_free === true,
        titulo: t.titulo || '',
        video_url: t.video_url || '',
        video_explicativo_url: t.video_explicativo_url || '',
        dia_semana: t.dia_semana !== null && t.dia_semana !== undefined ? String(t.dia_semana) : '',
        nivel: t.nivel || 'iniciante',
        ordem: t.ordem !== undefined && t.ordem !== null ? t.ordem : index,
        series: String(t.exercicios_detalhados?.[0]?.series || ''),
        repeticoes: t.exercicios_detalhados?.[0]?.repeticoes || '',
        descanso: t.exercicios_detalhados?.[0]?.intervalo || '',
        peso: t.exercicios_detalhados?.[0]?.carga || '',
        imagem_capa_url: t.imagem_capa_url || '',
        substituto_id_1: t.substituto_id_1 || '',
        substituto_1_info: t.substituto_1_info || null,
        substituto_id_2: t.substituto_id_2 || '',
        substituto_2_info: t.substituto_2_info || null,
        descricao_tecnica: t.descricao_tecnica || '',
        showSub1: !!t.substituto_id_1,
        showSub2: !!t.substituto_id_2,
        _isDirty: false
      })) || []
    });
    
    if (mod.tem_nivelamento) {
      const hasInter = mod.treinos?.some(t => t.nivel === 'intermediario');
      const hasAvanc = mod.treinos?.some(t => t.nivel === 'avancado');
      setExpandedSections({
        iniciante: true,
        intermediario: !!hasInter,
        avancado: !!hasAvanc
      });
    } else {
      setExpandedSections({ iniciante: true, intermediario: false, avancado: false });
    }
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openedLink = useRef(false);
  const discardDraft = async () => {
    if (!editingId || saving || !editorState.revision) return;
    if (!await confirm('Descartar o rascunho e as alterações deste formulário? O conteúdo publicado será mantido.')) return;
    setSaving(true);
    try {
      await api.discardWorkoutDraft('modalidade', editingId, editorState.revision);
      setShowForm(false);
      await loadData();
      toast.success('Rascunho descartado');
    } catch (error: any) { toast.error(error.message); }
    finally { setSaving(false); }
  };
  useEffect(() => {
    if (openedLink.current || !isAuthenticated || loading) return;
    const id = new URLSearchParams(window.location.search).get('edit');
    if (!id) return;
    openedLink.current = true;
    void handleEdit({ id } as Modalidade);
  }, [isAuthenticated, loading]);
  const startNewModality = () => {
    setShowForm(true);
    setEditingId(null);
    setSaveError(null);
    setDeletedVideoIds([]);
    setSelectedDayByNivel({});
    setEditorState({ revision: 0, baseVersion: 'new', published: false });
    newContentId.current = null;
    setFormData({
      nome: '', subtitulo: '', ordem_modalidade: 0, descricao: '', imagem_url: '',
      tem_nivelamento: false, descricao_iniciante: '', descricao_intermediario: '',
      descricao_avancado: '', configuracao_dias: {}, ativo: true, videos: []
    });
    setExpandedSections({ iniciante: true, intermediario: false, avancado: false });
  };

  const handleDelete = async (mod: Modalidade) => {
    if (!(await confirm(`Tem certeza que deseja excluir a modalidade "${mod.nome}" e todos os seus vídeos associados?`))) return;
    try {
      await api.deleteModalidadeTreino(mod.id);
      toast.success('Modalidade removida');
      loadData();
    } catch (err: any) {
      toast.error('Erro ao excluir');
    }
  };

  const handleSubstitutoInfoChange = (index: number, substitutoNum: 1 | 2, field: string, value: string) => {
    const newVideos = [...formData.videos];
    const infoField = `substituto_${substitutoNum}_info` as 'substituto_1_info' | 'substituto_2_info';
    newVideos[index] = {
      ...newVideos[index],
      [infoField]: {
        ...(newVideos[index][infoField] || {}),
        [field]: value
      },
      _isDirty: true
    };
    setFormData(prev => ({ ...prev, videos: newVideos }));
  };

  const renderVideoSection = (nivel: string, title: string, color: string) => {
    // SE NÃO TEM NIVELAMENTO: Mostra apenas o primeiro container com TODOS os vídeos
    if (!formData.tem_nivelamento && nivel !== 'iniciante') return null;
    
    const isExpanded = expandedSections[nivel];
    const displayTitle = formData.tem_nivelamento ? title : 'Conteúdo da Modalidade (Trilha Geral)';
    const duplicateIndexes = getPotentialDuplicateVideoIndexes(formData.videos);
    const exactDuplicateIndexes = getDuplicateVideoIndexes(formData.videos);
    
    // 1. Pega os vídeos e ordena
    // Lógica Corrigida:
    // - Se tem nivelamento: Filtra estritamente pelo nível (Iniciante, Intermediário ou Avançado).
    // - Se NÃO tem nivelamento (Trilha Geral): Mostra TODOS os vídeos da modalidade,
    //   independente do nível que tinham antes. Isso garante que cada modalidade
    //   exiba apenas o seu próprio conteúdo de forma isolada.
    const allFilteredVideos = formData.videos
      .map((v, i) => ({ ...v, originalIndex: i }))
      .filter(v => {
        if (formData.tem_nivelamento) {
          return v.nivel === nivel;
        }
        // Se não tem nivelamento, a "Trilha Geral" mostra tudo o que pertence a esta modalidade
        return true;
      })
      .sort((a, b) => {
        if (a.ordem !== b.ordem) return a.ordem - b.ordem;
        return a.titulo.localeCompare(b.titulo);
      });

    // 2. Agrupa por dia da semana
    const groupedByDay: Record<string, typeof allFilteredVideos> = {};
    allFilteredVideos.forEach(video => {
      const dia = String(video.dia_semana ?? '');
      if (!groupedByDay[dia]) groupedByDay[dia] = [];
      groupedByDay[dia].push(video);
    });

    // 3. Ordena os dias (vazio primeiro, depois 0 a 6)
    // Se não tem nivelamento, mostramos apenas os dias que possuem vídeos para não poluir
    const sortedDays = formData.tem_nivelamento 
      ? (groupedByDay[''] && groupedByDay[''].length > 0 ? ['', '0', '1', '2', '3', '4', '5', '6'] : ['0', '1', '2', '3', '4', '5', '6'])
      : Object.keys(groupedByDay).sort((a, b) => {
          if (a === '') return -1;
          if (b === '') return 1;
          return parseInt(a) - parseInt(b);
        });

    return (
      <div className="modality-level-section bg-white dark:bg-[#0f0f0f] border border-gray-200 dark:border-[#222] rounded-2xl shadow-sm overflow-hidden mb-8 transition-all">
        <div className="p-6 sm:p-10 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-100 dark:border-[#1a1a1a] pb-4 gap-4">
            <h3 className="text-[11px] font-normal uppercase tracking-wide text-gray-600 dark:text-gray-400 flex items-center gap-2 sm:gap-3 leading-snug">
              <div className={`w-1.5 h-1.5 rounded-full ${color} shrink-0`}></div>
              <span>{displayTitle}</span>
              <span className="ml-1 sm:ml-2 px-2 py-0.5 rounded bg-white dark:bg-[#1a1a1a] text-[9px] text-gray-500 font-normal shrink-0">{allFilteredVideos.length}</span>
            </h3>
            <div className="flex items-center gap-4 sm:gap-6 w-full sm:w-auto justify-between sm:justify-end shrink-0">
              <button
                type="button"
                onClick={() => handleAddVideo(nivel)}
                className={`modality-section-action text-[9px] font-normal uppercase tracking-wide ${color.replace('bg-', 'text-')} flex items-center gap-2 whitespace-nowrap`}
              >
                <PlusCircle size={14} /> <span className="hidden sm:inline">Adicionar</span> Vídeo
              </button>
              
              <button
                type="button"
                onClick={() => toggleSection(nivel)}
                className="modality-collapse-button px-3 py-2 rounded-lg bg-gray-50 dark:bg-[#1a1a1a] text-gray-500 dark:text-gray-400 hover:text-[#c8921a] hover:bg-white dark:hover:bg-[#222] transition-all flex items-center gap-1.5 whitespace-nowrap border border-gray-200 dark:border-[#333]"
              >
                <span className="text-[9px] font-normal uppercase tracking-wide mr-1">{isExpanded ? 'Colapsar' : 'Expandir'}</span>
                {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>
          </div>

          {isExpanded && (
            <div className="space-y-12 animate-in fade-in slide-in-from-top-2 duration-300">
              {/* Campo de Descrição Específica da Trilha */}
              {formData.tem_nivelamento && (
                <div className="modality-track-description space-y-3 p-6 rounded-2xl bg-gray-50/50 dark:bg-[#111]/50 border border-gray-200 dark:border-[#222]">
                  <div className="flex items-center gap-2">
                    <Edit3 size={12} className="text-[#c8921a]" />
                    <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Descrição Técnica da Trilha {title.split(' ').pop()}</label>
                  </div>
                  <textarea
                    value={(formData as any)[`descricao_${nivel}`] || ''}
                    onChange={(e) => setFormData({ ...formData, [`descricao_${nivel}`]: e.target.value })}
                    placeholder={`Descreva os objetivos específicos para os alunos do nível ${nivel}...`}
                    className="w-full min-h-[160px] bg-white dark:bg-[#0a0a0a] border border-gray-300 dark:border-[#333] rounded-xl px-4 py-3 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 resize-none transition-all shadow-sm"
                  />
                </div>
              )}

              {allFilteredVideos.length > 0 ? (
                <>
                  {/* Menu Horizontal de Dias */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-4 custom-scrollbar">
                    {sortedDays.map(dia => {
                      const videosDoDia = groupedByDay[dia] || [];
                      // Default to the first day if none selected
                      const activeDay = selectedDayByNivel[nivel] ?? sortedDays[0];
                      const isSelected = activeDay === dia;
                      const hasVideos = videosDoDia.length > 0;
                      
                      const title = dia === '' ? 'Conteúdo Geral' : getDiaNome(dia).split('(')[1]?.replace(')', '') || getDiaNome(dia);
                      
                      return (
                        <button
                          key={dia}
                          type="button"
                          onClick={() => selectDay(nivel, dia)}
                          className={`
                            px-4 py-2 rounded-xl border flex-shrink-0 transition-all flex items-center gap-2
                            ${isSelected 
                              ? 'bg-[#c8921a]/10 border-[#c8921a]/50 text-[#c8921a]' 
                              : 'bg-white dark:bg-[#111] border-gray-200 dark:border-[#333] text-gray-500 hover:border-[#c8921a]/30 hover:bg-gray-50 dark:hover:bg-[#1a1a1a]'}
                          `}
                        >
                          <span className="text-[10px] font-normal uppercase tracking-wide">{title}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-normal ${isSelected ? 'bg-[#c8921a] text-white' : 'bg-gray-200 dark:bg-[#222] text-gray-500'}`}>
                            {videosDoDia.length}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Conteúdo do Dia Selecionado */}
                  {(() => {
                    const activeDay = selectedDayByNivel[nivel] ?? sortedDays[0];
                    const videosDoDia = groupedByDay[activeDay] || [];
                    
                    return (
                      <div className="space-y-6 pt-4 border-t border-gray-100 dark:border-[#1a1a1a]">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[11px] font-normal uppercase tracking-[0.1em] text-gray-700 dark:text-gray-300">
                            {getDiaNome(activeDay)}
                          </h4>
                          <button 
                            type="button"
                            onClick={() => handleAddVideo(nivel, activeDay)}
                            className="px-4 py-2 rounded-md bg-[#c8921a] text-white hover:opacity-90 transition-all text-[9px] font-normal uppercase tracking-wide flex items-center justify-center gap-1.5 shadow-sm shadow-[#c8921a]/20"
                          >
                            <Plus size={14} /> Adicionar Exercício
                          </button>
                        </div>

                        {activeDay !== '' && (() => {
                          const levelKey = getDayConfigKey(nivel);
                          const dayConfig = formData.configuracao_dias[levelKey]?.[activeDay] || {};
                          return (
                            <div className="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-4 rounded-xl border-2 border-[#c8921a]/45 bg-[#c8921a]/5 p-4 sm:p-5">
                              <div className="md:col-span-2 flex items-center gap-3 border-b border-[#c8921a]/20 pb-3">
                                <div className="w-9 h-9 rounded-lg bg-[#c8921a]/15 text-[#c8921a] flex items-center justify-center shrink-0">
                                  <ImageIcon size={18} />
                                </div>
                                <div>
                                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={dayConfig.is_free === true} onChange={event => updateDayConfig(nivel, activeDay, 'is_free', event.target.checked)} />Disponível para Free — todos os exercícios desta sessão</label>
                                  <h5 className="text-xs font-medium text-gray-800 dark:text-gray-100">Card de {getDiaNome(activeDay)} no aplicativo</h5>
                                  <p className="text-[10px] text-gray-500 mt-0.5">Esta configuração é separada da imagem de capa dos exercícios.</p>
                                </div>
                              </div>
                              <div className="space-y-2">
                                <label className="text-[10px] font-medium uppercase tracking-wide text-gray-700 dark:text-gray-300">Nome exibido no card do dia</label>
                                <input
                                  value={dayConfig.titulo || ''}
                                  onChange={(event) => updateDayConfig(nivel, activeDay, 'titulo', event.target.value)}
                                  placeholder={videosDoDia[0]?.titulo || `Treino de ${getDiaNome(activeDay)}`}
                                  className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#444] rounded-md px-3 py-2.5 text-xs text-gray-700 dark:text-gray-200 outline-none focus:border-[#c8921a]"
                                />
                                <p className="text-[10px] text-gray-500">Este nome aparece abaixo do dia da semana no aplicativo.</p>
                              </div>
                              <div className="space-y-2">
                                <label className="text-[10px] font-medium uppercase tracking-wide text-gray-700 dark:text-gray-300">Imagem exclusiva do card do dia</label>
                                <div className="min-h-[120px] rounded-lg border border-gray-400 dark:border-[#444] bg-white dark:bg-[#111] p-2 flex items-center justify-center">
                                  <FileUpload
                                    type="imagem"
                                    value={dayConfig.imagem_url || ''}
                                    onChange={(url) => updateDayConfig(nivel, activeDay, 'imagem_url', url)}
                                    hideUrlInput
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                        
                        {videosDoDia.length === 0 ? (
                          <div className="py-12 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 dark:border-[#222] rounded-2xl text-gray-400">
                            <Calendar size={32} className="opacity-20 text-gray-400 mb-4" />
                            <p className="text-[10px] uppercase font-normal tracking-wide">Nenhum exercício neste dia</p>
                          </div>
                        ) : (
                          <div className="space-y-6 animate-in fade-in duration-300">
                            {videosDoDia.map((video, fIndex) => (
                              <div key={`${nivel}-${video.id || video.originalIndex}-${video.ordem}`} className={`modality-exercise-card ${expandedExerciseIndex === video.originalIndex ? 'is-expanded' : ''} group relative p-6 sm:p-8 rounded-2xl border bg-gray-50/30 dark:bg-[#0a0a0a] transition-all flex flex-col gap-6 sm:gap-8 mt-4 sm:mt-0 ${duplicateIndexes.has(video.originalIndex) ? 'border-red-400 ring-1 ring-red-300' : 'border-gray-400 dark:border-[#444] hover:border-[#c8921a]/40'}`}>
                                <button
                                  type="button"
                                  className="exercise-mobile-summary"
                                  onClick={() => setExpandedExerciseIndex(current => current === video.originalIndex ? null : video.originalIndex)}
                                  aria-expanded={expandedExerciseIndex === video.originalIndex}
                                >
                                  <span className="exercise-mobile-number">{fIndex + 1}</span>
                                  <span className="exercise-mobile-copy">
                                    <strong>{video.titulo || 'Exercício sem título'}</strong>
                                    <small>{video.series || '—'} séries · {video.repeticoes || 'sem repetições'}</small>
                                  </span>
                                  {expandedExerciseIndex === video.originalIndex ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                </button>
                                {duplicateIndexes.has(video.originalIndex) && (
                                  <div className="absolute top-3 right-14 rounded-full bg-red-50 px-3 py-1 text-[9px] font-medium uppercase tracking-wide text-red-600">
                                    {exactDuplicateIndexes.has(video.originalIndex) ? 'Duplicado' : 'Mesmo título'}
                                  </div>
                                )}
                                <div className="absolute -left-3 sm:-left-4 top-4 sm:top-8 flex flex-col gap-1.5 sm:gap-2 z-10 scale-[0.80] sm:scale-100">
                                  <div className={`w-8 h-8 rounded-lg ${color} text-white flex items-center justify-center text-[11px] font-normal shadow-sm`}>
                                    {fIndex + 1}
                                  </div>
                                  <div className="flex flex-col items-center justify-center gap-0.5 bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] rounded-md py-0.5 shadow-md overflow-hidden w-8">
                                    <button 
                                      type="button" 
                                      onClick={() => moveVideo(video.originalIndex, 'up')} 
                                      disabled={fIndex === 0}
                                      className="w-full flex items-center justify-center p-1 text-gray-500 hover:text-[#c8921a] hover:bg-gray-50 dark:hover:bg-[#1a1a1a] transition-all disabled:opacity-20"
                                    >
                                      <ChevronUp size={16} />
                                    </button>
                                    <div className="h-[1px] w-full bg-white dark:bg-[#222]"></div>
                                    <button 
                                      type="button" 
                                      onClick={() => moveVideo(video.originalIndex, 'down')} 
                                      disabled={fIndex === videosDoDia.length - 1}
                                      className="w-full flex items-center justify-center p-1 text-gray-500 hover:text-[#c8921a] hover:bg-gray-50 dark:hover:bg-[#1a1a1a] transition-all disabled:opacity-20"
                                    >
                                      <ChevronDown size={16} />
                                    </button>
                                  </div>
                                </div>
                              
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                                <div className="lg:col-span-3 space-y-6">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Título do Vídeo</label>
                                    <input
                                      value={video.titulo}
                                      onChange={(e) => handleVideoChange(video.originalIndex, 'titulo', e.target.value)}
                                      placeholder="Ex: Aula 01"
                                      className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#333] rounded-md px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal"
                                    />
                                  </div>

                                  {!formData.tem_nivelamento && video.dia_semana === '' && (
                                    <div className="space-y-2">
                                      <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-100">
                                        <input type="checkbox" checked={video.is_free === true}
                                          onChange={event => handleVideoChange(video.originalIndex, 'is_free', event.target.checked)} />
                                        Disponível para Free
                                      </label>
                                      <p className="text-xs text-gray-500">Marcado: este vídeo fica disponível durante os 3 dias de teste. Desmarcado: exige o plano Completo.</p>
                                    </div>
                                  )}

                                  <div className={`grid grid-cols-1 ${formData.tem_nivelamento ? 'sm:grid-cols-2' : ''} gap-4`}>
                                    <div className="space-y-2">
                                      <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Treino</label>
                                      <select value={video.dia_semana} onChange={(e) => handleVideoChange(video.originalIndex, 'dia_semana', e.target.value)} className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#333] rounded-md px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal appearance-none">
                                        <option value="">Geral</option><option value="0">TREINO 1 (Segunda)</option><option value="1">TREINO 2 (Terça)</option><option value="2">TREINO 3 (Quarta)</option><option value="3">TREINO 4 (Quinta)</option><option value="4">TREINO 5 (Sexta)</option><option value="5">TREINO 6 (Sábado)</option><option value="6">TREINO 7 (Domingo)</option>
                                      </select>
                                    </div>

                                    {formData.tem_nivelamento && (
                                      <div className="space-y-2">
                                        <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Nível</label>
                                        <select value={video.nivel} onChange={(e) => handleVideoChange(video.originalIndex, 'nivel', e.target.value)} className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#333] rounded-md px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal appearance-none">
                                          <option value="iniciante">Iniciante</option><option value="intermediario">Intermediário</option><option value="avancado">Avançado</option>
                                        </select>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                
                                <div className="lg:col-span-5 space-y-4">
                                  <div className="space-y-2">
                                    <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Vídeo de Execução</label>
                                    <div className="flex items-center gap-3">
                                      <div className="flex-1 h-[42px] bg-white dark:bg-[#111] border border-gray-400 dark:border-[#333] rounded-md flex items-center px-3 sm:px-4 overflow-hidden shadow-inner">
                                        <span className="truncate text-[11px] font-normal text-gray-500">{video.video_url ? 'Vídeo de execução adicionado' : 'Nenhum vídeo selecionado'}</span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <FileUpload type="video" showAutomaticCover={false} value={video.video_url} onChange={(url) => handleVideoChange(video.originalIndex, 'video_url', url)} hideUrlInput compact />
                                        <MediaSelectorPopover
                                          bibliotecaExercicios={bibliotecaExercicios}
                                          selectedValue={video.video_url}
                                          compareKey="video_url"
                                          onSelect={(libEx) => handleVideoChange(video.originalIndex, 'video_url', libEx.video_url)}
                                        >
                                          <button type="button" className="w-10 h-[42px] rounded-md border border-[#c8921a]/30 bg-white dark:bg-[#111] text-[#c8921a] flex items-center justify-center hover:bg-[#c8921a] hover:text-white transition-all"><LayoutGrid size={18} /></button>
                                        </MediaSelectorPopover>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Vídeo Explicativo</label>
                                    <div className="flex items-center gap-3">
                                      <div className="flex-1 h-[42px] bg-white dark:bg-[#111] border border-gray-400 dark:border-[#333] rounded-md flex items-center px-3 sm:px-4 overflow-hidden shadow-inner">
                                        <span className="truncate text-[11px] font-normal text-gray-500">{video.video_explicativo_url ? 'Vídeo explicativo adicionado' : 'Nenhum vídeo selecionado'}</span>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <FileUpload type="video" value={video.video_explicativo_url} onChange={(url) => handleVideoChange(video.originalIndex, 'video_explicativo_url', url)} hideUrlInput compact />
                                        <MediaSelectorPopover
                                          bibliotecaExercicios={bibliotecaExercicios}
                                          selectedValue={video.video_explicativo_url}
                                          compareKey="video_url"
                                          onSelect={(libEx) => handleVideoChange(video.originalIndex, 'video_explicativo_url', libEx.video_url)}
                                        >
                                          <button type="button" className="w-10 h-[42px] rounded-md border border-[#c8921a]/30 bg-white dark:bg-[#111] text-[#c8921a] flex items-center justify-center hover:bg-[#c8921a] hover:text-white transition-all"><LayoutGrid size={18} /></button>
                                        </MediaSelectorPopover>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="lg:col-span-4 space-y-2">
                                  <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 block text-center">Imagem de Capa (Opcional)</label>
                                  <div className="modality-cover-field flex min-h-[120px] items-center justify-center overflow-hidden">
                                    <FileUpload 
                                      type="imagem" 
                                      value={video.imagem_capa_url || ''} 
                                      onChange={(url) => handleVideoChange(video.originalIndex, 'imagem_capa_url', url)} 
                                      hideUrlInput 
                                    />
                                  </div>
                                  <AutomaticVideoCover controlsOnly videoUrl={video.video_url} coverValue={video.imagem_capa_url} onCoverChange={(url) => handleVideoChange(video.originalIndex, 'imagem_capa_url', url)} />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Descrição/Observações do Treino</label>
                                <textarea
                                  value={video.descricao_tecnica || ''}
                                  onChange={(e) => handleVideoChange(video.originalIndex, 'descricao_tecnica', e.target.value)}
                                  placeholder="Ex: Manter as costas retas durante todo o movimento..."
                                  className="w-full min-h-[160px] bg-white dark:bg-[#111] border border-gray-400 dark:border-[#333] rounded-md px-4 py-2 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 resize-none"
                                />
                              </div>

                              {/* Informações Técnicas do Exercício Principal */}
                              <div className="modality-technical-grid w-full grid grid-cols-2 md:grid-cols-4 gap-6 p-6 rounded-xl bg-white/50 dark:bg-[#111]/50 border border-gray-200 dark:border-[#222]">
                                <div className="space-y-2"><label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block">Séries</label><input value={video.series || ''} onChange={(e) => handleVideoChange(video.originalIndex, 'series', e.target.value)} placeholder="3" className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" /></div>
                                <div className="space-y-2"><label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block">Repetições</label><input value={video.repeticoes || ''} onChange={(e) => handleVideoChange(video.originalIndex, 'repeticoes', e.target.value)} placeholder="12-15" className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" /></div>
                                <div className="space-y-2"><label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block" title="Tempo Descanso">Descanso</label><input value={video.descanso || ''} onChange={(e) => handleVideoChange(video.originalIndex, 'descanso', e.target.value)} placeholder="45s" className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" /></div>
                                <div className="space-y-2"><label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block">Peso (Kg)</label><input value={video.peso || ''} onChange={(e) => handleVideoChange(video.originalIndex, 'peso', e.target.value)} placeholder="Livre" className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" /></div>
                              </div>

                              <div className="flex flex-col gap-6">
                                <div className="flex items-center justify-between border-t border-gray-100 dark:border-[#1a1a1a] pt-6">
                                  <h4 className="text-[10px] font-normal uppercase tracking-wide text-[#c8921a]">Opções de Substituição</h4>
                                  
                                  {(!video.showSub1 || !video.showSub2) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!video.showSub1) handleVideoChange(video.originalIndex, 'showSub1', true as any);
                                        else if (!video.showSub2) handleVideoChange(video.originalIndex, 'showSub2', true as any);
                                      }}
                                      className="px-4 py-1.5 rounded-md bg-[#c8921a] text-white hover:opacity-90 text-[9px] font-normal uppercase tracking-wide transition-all shadow-md shadow-[#c8921a]/20"
                                    >
                                      {video.showSub1 ? 'Adicionar 2º Substituto' : 'Adicionar Substituto'}
                                    </button>
                                  )}
                                </div>

                                <div className="space-y-12">
                                  {[1, 2].map((num) => {
                                    const showField = `showSub${num}` as 'showSub1' | 'showSub2';
                                    if (!video[showField]) return null;

                                    const substitutoIdField = `substituto_id_${num}` as keyof VideoTreino;
                                    const infoField = `substituto_${num}_info` as 'substituto_1_info' | 'substituto_2_info';
                                    const selectedId = video[substitutoIdField] as string;
                                    const selectedEx = bibliotecaExercicios.find(ex => ex.id === selectedId);
                                    const info = video[infoField] || {};

                                    return (
                                      <div key={num} className="modality-substitute-card p-8 rounded-2xl border border-[#c8921a]/30 bg-white dark:bg-[#050505] shadow-sm space-y-8 relative animate-in fade-in slide-in-from-top-4 duration-500">
                                        <div className="absolute -top-3 left-6 px-4 py-1 rounded-full bg-[#fbf5e8] dark:bg-[#1a1305] border border-[#c8921a]/30 text-[#2d2106] dark:text-[#c8921a] text-[9px] font-normal uppercase tracking-wide">
                                          Exercício Substituto {num}
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            const newVideos = [...formData.videos];
                                            newVideos[video.originalIndex] = {
                                              ...newVideos[video.originalIndex],
                                              [showField]: false,
                                              [substitutoIdField]: '',
                                              [infoField]: null,
                                              _isDirty: true
                                            };
                                            setFormData(prev => ({ ...prev, videos: newVideos }));
                                          }}
                                          className="absolute top-4 right-4 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-full transition-all border border-red-500/20"
                                          title="Remover este substituto"
                                        >
                                          <X size={18} />
                                        </button>

                                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                                          <div className="space-y-6">
                                            <div className="space-y-2">
                                              <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5">Vídeo de Execução (Substituto)</label>
                                              <MediaSelectorPopover
                                                title="Mídias Privadas"
                                                bibliotecaExercicios={bibliotecaExercicios}
                                                selectedValue={selectedId}
                                                compareKey="id"
                                                onSelect={(libEx) => handleVideoChange(video.originalIndex, substitutoIdField, libEx.id)}
                                                onClear={() => handleVideoChange(video.originalIndex, substitutoIdField, '')}
                                              >
                                                <button type="button" className="w-full h-[46px] px-4 rounded-md border border-gray-400 dark:border-[#333] bg-gray-50 dark:bg-[#111] flex items-center justify-between hover:border-[#c8921a] transition-all group shadow-inner">
                                                  <span className="text-xs text-gray-600 dark:text-gray-300 truncate font-normal">
                                                    {selectedEx ? selectedEx.nome : 'Selecionar da biblioteca...'}
                                                  </span>
                                                  <div className="flex items-center gap-3">
                                                    {selectedEx && <div className="w-6 h-6 rounded bg-black overflow-hidden border border-gray-300"><video src={`${selectedEx.video_url}#t=0.5`} className="w-full h-full object-cover" muted /></div>}
                                                    <LayoutGrid size={16} className="text-gray-400 group-hover:text-[#c8921a]" />
                                                  </div>
                                                </button>
                                              </MediaSelectorPopover>

                                            </div>

                                            <div className="space-y-2">
                                              <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5">Vídeo Explicativo (Opcional)</label>
                                              <div className="flex items-center gap-3">
                                                <div className="flex-1 h-[46px] bg-white dark:bg-[#111] border border-gray-300 dark:border-[#222] rounded-md flex items-center px-4 overflow-hidden shadow-inner">
                                                  <span className="text-xs text-gray-400 truncate font-normal">{info.video_explicativo_url || 'Selecione mídia...'}</span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                  <FileUpload type="video" value={info.video_explicativo_url || ''} onChange={(url) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'video_explicativo_url', url)} hideUrlInput compact />
                                                  <MediaSelectorPopover
                                                    bibliotecaExercicios={bibliotecaExercicios}
                                                    selectedValue={info.video_explicativo_url}
                                                    compareKey="video_url"
                                                    onSelect={(libEx) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'video_explicativo_url', libEx.video_url)}
                                                  >
                                                    <button type="button" className="w-[46px] h-[46px] rounded-md border border-[#c8921a]/30 bg-white dark:bg-[#111] text-[#c8921a] flex items-center justify-center hover:bg-[#c8921a] hover:text-white transition-all"><LayoutGrid size={18} /></button>
                                                  </MediaSelectorPopover>
                                                </div>
                                              </div>
                                            </div>

                                            <div className="space-y-2">
                                              <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5">Título p/ App</label>
                                              <input
                                                value={selectedEx ? selectedEx.nome : ''}
                                                disabled
                                                className="w-full h-[46px] bg-white dark:bg-[#111] border border-gray-300 dark:border-[#222] rounded-md px-4 py-2.5 text-xs text-gray-400 font-normal uppercase shadow-inner"
                                                placeholder="Selecione um exercício..."
                                              />
                                            </div>
                                          </div>

                                          <div className="space-y-2">
                                            <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 block text-center">Imagem de Capa do Substituto</label>
                                            <div className="modality-cover-field flex min-h-[120px] items-center justify-center overflow-hidden">
                                              <FileUpload 
                                                type="imagem" 
                                                value={info.imagem_capa_url || ''} 
                                                onChange={(url) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'imagem_capa_url', url)} 
                                                compact 
                                                hideUrlInput 
                                              />
                                            </div>
                                            <AutomaticVideoCover controlsOnly videoUrl={selectedEx?.video_url} coverValue={info.imagem_capa_url} onCoverChange={(url) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'imagem_capa_url', url)} />
                                          </div>
                                        </div>

                                        <div className="modality-substitute-metrics w-full grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 p-4 sm:p-6 rounded-xl bg-white/50 dark:bg-[#111]/50 border border-gray-200 dark:border-[#222]">
                                          <div className="space-y-2">
                                            <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block">Séries</label>
                                            <input 
                                              value={info.series || ''} 
                                              onChange={(e) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'series', e.target.value)} 
                                              placeholder="3" 
                                              className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" 
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block">Repetições</label>
                                            <input 
                                              value={info.repeticoes || ''} 
                                              onChange={(e) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'repeticoes', e.target.value)} 
                                              placeholder="12-15" 
                                              className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" 
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block" title="Tempo Descanso">Descanso</label>
                                            <input 
                                              value={info.descanso || ''} 
                                              onChange={(e) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'descanso', e.target.value)} 
                                              placeholder="45s" 
                                              className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" 
                                            />
                                          </div>
                                          <div className="space-y-2">
                                            <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 ml-0.5 truncate block">Peso (Kg)</label>
                                            <input 
                                              value={info.peso || ''} 
                                              onChange={(e) => handleSubstitutoInfoChange(video.originalIndex, num as 1 | 2, 'peso', e.target.value)} 
                                              placeholder="Livre" 
                                              className="w-full bg-white dark:bg-[#0a0a0a] border border-gray-400 dark:border-[#444] rounded-md px-3 sm:px-4 py-2.5 text-xs focus:border-[#c8921a] outline-none text-gray-700 dark:text-gray-300 font-normal" 
                                            />
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>

                              <button type="button" onClick={() => handleRemoveVideo(video.originalIndex)} className="absolute top-3 right-3 sm:top-4 sm:right-4 w-8 h-8 flex items-center justify-center p-0 text-red-500 bg-red-50 dark:bg-red-950/30 hover:text-white hover:bg-red-500 rounded-full transition-all shadow-sm"><Trash2 size={16} className="shrink-0" /></button>
                            </div>
                          ))}
                        </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div className="py-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 dark:border-[#222] rounded-3xl text-gray-400 animate-in fade-in duration-500">
                  <div className="p-5 rounded-full bg-gray-50 dark:bg-[#111] mb-6">
                    <Video size={40} className="opacity-20 text-[#c8921a]" />
                  </div>
                  <h4 className="text-[11px] font-normal uppercase tracking-wide text-gray-500 mb-2">Trilha Vazia</h4>
                  <p className="text-[9px] uppercase font-normal tracking-wide text-gray-400 mb-8 max-w-[280px] text-center leading-relaxed">
                    Esta seção de nível {nivel} ainda não possui conteúdos. Deseja adicionar o primeiro exercício?
                  </p>
                  <button 
                    type="button" 
                    onClick={() => handleAddVideo(nivel)} 
                    className="px-8 py-3 rounded-md bg-[#c8921a]/10 text-[#c8921a] border border-[#c8921a]/30 hover:bg-[#c8921a] hover:text-white text-[9px] font-normal uppercase tracking-wide transition-all flex items-center gap-2"
                  >
                    <Plus size={14} /> Adicionar Primeiro Exercício ({nivel})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  if (loading && !showForm) {
    return (
      <div className="min-h-screen bg-[#fafafa] dark:bg-[#0a0a0a] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#c8921a]/20 border-t-[#c8921a] rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="modalidades-page p-6 pb-28 sm:p-10 sm:pb-10 bg-[#fafafa] dark:bg-[#0a0a0a] min-h-screen">
      <div className="w-full max-w-[1400px] mx-auto space-y-12">
        
        <div className="modalidades-page-header flex flex-col sm:flex-row sm:items-center justify-between border-b border-gray-100 dark:border-[#222] pb-8 gap-6">
          <div className="flex items-center gap-5">
            <div className="p-4 bg-white dark:bg-[#111] border border-[#c8921a]/20 rounded-xl shadow-sm">
              <LayoutGrid size={32} className="text-[#c8921a]" />
            </div>
            <div>
              <h1 className="text-xl font-light text-gray-400 dark:text-gray-500 tracking-tight uppercase">
                Gestão de <span className="text-gray-800 dark:text-white font-normal">Modalidades</span>
              </h1>
              <p className="text-[10px] text-gray-400 font-normal uppercase tracking-wide mt-1">Configuração de Trilhas de Treinamento</p>
            </div>
          </div>
          
          {!showForm && (
            <button 
              onClick={startNewModality}
              className="w-fit sm:w-auto px-6 py-2.5 rounded-md bg-[#c8921a] text-[#2d2106] text-[10px] font-normal uppercase tracking-wide shadow-sm shadow-[#c8921a]/20 hover:scale-105 transition-all flex items-center justify-center gap-2"
            >
              <Plus size={14} /> Nova Modalidade
            </button>
          )}
        </div>

        {showForm ? (
          <div className="modality-editor animate-in fade-in slide-in-from-top-4 duration-500">
            <div className="modality-editor-header flex items-center gap-4 mb-8">
              <button 
                onClick={() => setShowForm(false)}
                className="p-2 rounded-full bg-white dark:bg-[#111] border border-gray-200 dark:border-[#333] text-gray-400 hover:text-[#c8921a] transition-all shadow-sm"
                title="Voltar para a listagem"
              >
                <ChevronDown size={20} className="rotate-90" />
              </button>
              <div>
                <h2 className="text-xs font-normal uppercase tracking-wide text-gray-700 dark:text-gray-300">
                  {editingId ? 'Editando Modalidade' : 'Novo Registro de Modalidade'}
                </h2>
                <p className="text-[10px] text-gray-400 uppercase font-normal tracking-wide mt-0.5">Preencha os dados técnicos da trilha abaixo</p>
              </div>
            </div>

            <nav className="modality-editor-steps" aria-label="Etapas da modalidade">
              <a href="#dados-modalidade"><span>1</span> Dados</a>
              <a href="#niveis-modalidade"><span>2</span> Níveis</a>
              <a href="#exercicios-modalidade"><span>3</span> Exercícios</a>
            </nav>

            <form onSubmit={handleSubmit} className="modalidades-form space-y-10">
              <WorkoutDraftNotice revision={editorState.revision} published={editorState.published} />
              <div id="dados-modalidade" className="modality-identity-card bg-white dark:bg-[#0f0f0f] border border-gray-200 dark:border-[#222] rounded-2xl shadow-sm overflow-hidden">
                <div className="modality-card-content p-8 sm:p-12 space-y-12">
                  <div className="border-b border-gray-100 dark:border-[#1a1a1a] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h3 className="text-[11px] font-normal uppercase tracking-wide text-gray-400 flex items-center gap-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-[#c8921a]"></div>
                      Identidade da Trilha
                    </h3>
                    <div className="modality-toggle-grid flex items-center gap-6">
                      <div className="modality-toggle-card flex items-center gap-3">
                        <span className="text-[9px] font-normal uppercase tracking-wide text-gray-400">Status Ativo</span>
                        <Switch
                          className="modality-switch"
                          checked={formData.ativo}
                          onCheckedChange={(v) => setFormData({...formData, ativo: v})}
                        />
                      </div>
                      <div className="modality-toggle-card flex items-center gap-3">
                        <span className="text-[9px] font-normal uppercase tracking-wide text-gray-400">Nivelamento</span>
                        <Switch
                          className="modality-switch"
                          checked={formData.tem_nivelamento}
                          onCheckedChange={(v) => setFormData({...formData, tem_nivelamento: v})}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                    <div className="lg:col-span-7 space-y-8">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Nome da Modalidade (Exibido no App)</label>
                          <input
                            value={formData.nome}
                            onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                            placeholder="Ex: MUSCULAÇÃO FEMININA"
                            className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#444] rounded-md px-4 py-3 text-xs focus:outline-none focus:border-[#c8921a] text-gray-700 dark:text-gray-300 font-normal transition-all"
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <label htmlFor="modality-order" className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Ordem de exibição no mobile</label>
                          <input
                            id="modality-order"
                            type="number"
                            min={0}
                            step={1}
                            value={formData.ordem_modalidade}
                            onChange={(e) => setFormData({ ...formData, ordem_modalidade: parseInt(e.target.value) || 0 })}
                            placeholder="Ex: 1"
                            className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#444] rounded-md px-4 py-3 text-xs focus:outline-none focus:border-[#c8921a] text-gray-700 dark:text-gray-300 font-normal transition-all"
                          />
                          <p className="text-xs text-gray-500">Use 1 para a primeira posição, 2 para a segunda e 3 para a terceira. Zero usa o padrão: Sua Jornada → Academia → Em Casa. Publique as edições para aplicar no aplicativo.</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Subtítulo do Card (Exibido no App)</label>
                        <input
                          value={formData.subtitulo}
                          onChange={(e) => setFormData({ ...formData, subtitulo: e.target.value })}
                          placeholder="Ex: Ajuste seu nível de treinamento"
                          className="w-full bg-white dark:bg-[#111] border border-gray-400 dark:border-[#444] rounded-md px-4 py-3 text-[11px] focus:outline-none focus:border-[#c8921a] text-gray-900 dark:text-white font-normal transition-all"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500">Descrição Técnica</label>
                        <textarea
                          value={formData.descricao}
                          onChange={(e) => setFormData({ ...formData, descricao: e.target.value })}
                          placeholder="Descreva o propósito e os benefícios desta trilha..."
                          className="w-full min-h-[140px] bg-white dark:bg-[#111] border border-gray-400 dark:border-[#444] rounded-md px-4 py-3 text-[11px] focus:outline-none focus:border-[#c8921a] text-gray-800 dark:text-gray-200 resize-none font-normal leading-relaxed transition-all"
                        />
                      </div>
                    </div>

                    <div className="lg:col-span-5 space-y-4">
                      <label className="text-[10px] font-normal uppercase tracking-wide text-gray-500 block text-center">Banner de Topo (App Mobile)</label>
                      <div className="modality-cover-field flex min-h-[120px] items-center justify-center overflow-hidden">
                        <FileUpload
                          type="imagem"
                          value={formData.imagem_url}
                          onChange={(url) => setFormData({ ...formData, imagem_url: url })}
                          hideUrlInput
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Botão de Conteúdo Geral APENAS quando NÃO tem nivelamento */}
              {!formData.tem_nivelamento ? (
                <>
                  {formData.videos.length === 0 && (
                    <div className="py-20 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 dark:border-[#222] rounded-3xl text-gray-400 bg-white dark:bg-[#0f0f0f] animate-in fade-in duration-500">
                      <div className="p-5 rounded-full bg-gray-50 dark:bg-[#111] mb-6">
                        <Video size={40} className="opacity-20 text-[#c8921a]" />
                      </div>
                      <h4 className="text-[11px] font-normal uppercase tracking-wide text-gray-500 mb-2">Trilha Geral não Iniciada</h4>
                      <p className="text-[9px] uppercase font-normal tracking-wide text-gray-400 mb-8 max-w-[280px] text-center leading-relaxed">
                        Esta modalidade está configurada como trilha única. Deseja adicionar o primeiro conteúdo?
                      </p>
                      <button 
                        type="button" 
                        onClick={() => handleAddVideo('iniciante')} 
                        className="px-8 py-3 rounded-md bg-[#c8921a] text-[#2d2106] text-[9px] font-normal uppercase tracking-wide shadow-sm shadow-[#c8921a]/10 hover:scale-105 transition-all flex items-center gap-2"
                      >
                        <Plus size={14} /> Criar Primeiro Conteúdo
                      </button>
                    </div>
                  )}
                  {renderVideoSection('iniciante', 'Conteúdo Geral', 'bg-[#c8921a]')}
                </>
              ) : (
                <div id="niveis-modalidade" className="space-y-6">
                  {/* Menu Horizontal de Níveis */}
                  <div className="modality-level-tabs flex items-center gap-3 overflow-x-auto pb-2 custom-scrollbar">
                    {[
                      { id: 'iniciante', title: 'Iniciante', color: 'bg-emerald-500', textClass: 'text-emerald-500', borderClass: 'border-emerald-500/50', bgClass: 'bg-emerald-500/10' },
                      { id: 'intermediario', title: 'Intermediário', color: 'bg-[#c8921a]', textClass: 'text-[#c8921a]', borderClass: 'border-[#c8921a]/50', bgClass: 'bg-[#c8921a]/10' },
                      { id: 'avancado', title: 'Avançado', color: 'bg-red-500', textClass: 'text-red-500', borderClass: 'border-red-500/50', bgClass: 'bg-red-500/10' }
                    ].map(nivel => {
                      const isSelected = selectedNivelTab === nivel.id;
                      const videoCount = formData.videos.filter(v => v.nivel === nivel.id).length;
                      return (
                        <button
                          key={nivel.id}
                          type="button"
                          onClick={() => setSelectedNivelTab(nivel.id)}
                          className={`
                            px-4 py-2 rounded-xl border flex-shrink-0 transition-all flex items-center gap-2
                            ${isSelected 
                              ? `${nivel.bgClass} ${nivel.borderClass} ${nivel.textClass}`
                              : 'bg-white dark:bg-[#111] border-gray-200 dark:border-[#333] text-gray-500 hover:bg-gray-50 dark:hover:bg-[#1a1a1a]'}
                          `}
                        >
                          <span className="text-[10px] font-normal uppercase tracking-[0.1em]">{nivel.title}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-normal ${isSelected ? `${nivel.color} text-white` : 'bg-gray-200 dark:bg-[#222] text-gray-500'}`}>
                            {videoCount}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div id="exercicios-modalidade" className="animate-in fade-in duration-300">
                    {selectedNivelTab === 'iniciante' && renderVideoSection('iniciante', 'Trilha Nível Iniciante', 'bg-emerald-500')}
                    {selectedNivelTab === 'intermediario' && renderVideoSection('intermediario', 'Trilha Nível Intermediário', 'bg-[#c8921a]')}
                    {selectedNivelTab === 'avancado' && renderVideoSection('avancado', 'Trilha Nível Avançado', 'bg-red-500')}
                  </div>
                </div>
              )}

              {/* Botões de Ação Fixos no Rodapé durante Edição */}
              {saveError && (
                <div className="modality-save-error" role="alert">
                  <AlertTriangle size={18} />
                  <span>{saveError}</span>
                  <button type="button" onClick={() => setSaveError(null)} aria-label="Fechar aviso"><X size={16} /></button>
                </div>
              )}
              {!!editorState.revision && <div className="flex justify-end"><button type="button" disabled={saving} onClick={discardDraft} className="px-3 py-2 text-xs text-red-600 disabled:opacity-50">Descartar rascunho</button></div>}
              <div className="modality-action-bar flex-wrap fixed bottom-0 left-0 right-0 sm:left-64 bg-white/80 dark:bg-black/80 backdrop-blur-md border-t border-gray-200 dark:border-[#222] p-4 z-[100] flex gap-4 justify-end shadow-2xl">
                <button type="button" onClick={() => setShowForm(false)} className="px-6 py-2.5 rounded-md border border-gray-300 dark:border-[#333] text-[10px] font-normal uppercase tracking-wide text-gray-500 hover:bg-gray-50 transition-all bg-white dark:bg-black">Cancelar</button>
                <button type="submit" disabled={saving} className="px-10 py-2.5 rounded-md bg-[#c8921a] text-[#2d2106] text-[10px] font-normal uppercase tracking-wide shadow-sm shadow-[#c8921a]/20 hover:scale-105 transition-all disabled:opacity-50 flex items-center gap-2">
                  {saving ? (<><div className="w-3 h-3 border-2 border-[#2d2106]/20 border-t-[#2d2106] rounded-full animate-spin"></div> Salvando...</>) : (<><Save size={14} className="hidden sm:block shrink-0" /> <span>Salvar rascunho</span></>)}
                </button>
                <button type="button" disabled={saving} onClick={e => handleSubmit(e, true)} className="px-6 py-2.5 rounded-md bg-emerald-700 text-white text-xs disabled:opacity-50">Publicar edições</button>
              </div>
              
              {/* Espaçador para o rodapé fixo não cobrir o conteúdo */}
              <div className="h-24"></div>
            </form>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[...modalidades].sort(compareModalities).map((mod) => (
              <div key={mod.id} className="item-card group overflow-hidden border border-[#c8921a]/20">
                <div className="h-44 relative bg-black">
                  {mod.imagem_url ? (
                    <img src={mod.imagem_url} alt={mod.nome} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-110 transition-all duration-500" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gray-900"><LayoutGrid size={40} className="text-gray-800" /></div>
                  )}
                  <div className="absolute top-4 left-4 z-10 flex gap-2">
                    <span className={`px-2.5 py-1 rounded text-[8px] font-normal uppercase tracking-wide shadow-sm ${mod.ativo ? 'bg-emerald-500 text-white' : 'bg-gray-500 text-white'}`}>{mod.ativo ? 'Ativo' : 'Offline'}</span>
                    {mod.tem_nivelamento && (<span className="px-2.5 py-1 rounded bg-blue-500 text-white text-[8px] font-normal uppercase tracking-wide shadow-sm">Trilha</span>)}
                  </div>
                  <div className="absolute top-4 right-4 z-10"><div className="bg-black/60 backdrop-blur-md border border-white/10 px-3 py-1.5 rounded-lg flex items-center gap-2 text-white shadow-xl"><Video size={12} className="text-[#c8921a]" /><span className="text-[10px] font-normal">{mod.treinos?.length || 0}</span></div></div>
                </div>
                <div className="p-6 flex flex-col gap-4">
                  <div>
                    <p className="text-xs text-amber-700 dark:text-amber-300">{mod.draftStatus}</p>
                    <h3 className="text-lg font-normal text-gray-900 dark:text-white uppercase tracking-tight group-hover:text-[#c8921a] transition-colors">{mod.nome}</h3>
                    <p className="text-xs text-[#c8921a] mt-1">Ordem no mobile: {modalityPosition(mod) === 999 ? 'após as principais' : modalityPosition(mod)}{!mod.ordem_modalidade ? ' (automática)' : ''}</p>
                    <p className="text-xs text-gray-500 line-clamp-2 mt-2 leading-relaxed">{mod.descricao || 'Sem descrição técnica disponível para esta modalidade.'}</p>
                  </div>
                  <div className="flex gap-2 pt-2 border-t border-gray-50 dark:border-[#1a1a1a]">
                    <button onClick={() => handleEdit(mod)} className="flex-1 py-2 rounded-md bg-[#c8921a] text-white text-[9px] font-normal uppercase tracking-wide shadow-sm hover:opacity-90 transition-all flex items-center justify-center gap-2"><Edit3 size={12} /> Editar</button>
                    <button disabled={mod.draftStatus !== 'Publicado'} onClick={() => handleDelete(mod)} className="p-2 w-10 flex items-center justify-center rounded-md bg-red-50 dark:bg-red-950/20 text-red-500 hover:bg-red-500 hover:text-white transition-all"><Trash2 size={14} /></button>
                  </div>
                </div>
              </div>
            ))}
            {modalidades.length === 0 && (
              <div className="col-span-full py-32 flex flex-col items-center justify-center border-2 border-dashed border-gray-200 dark:border-[#222] rounded-3xl">
                <LayoutGrid size={48} className="text-gray-200 dark:text-gray-800 mb-6" /><h3 className="text-gray-500 dark:text-gray-400 font-normal uppercase tracking-wide text-xs">Nenhuma Modalidade Encontrada</h3><p className="text-gray-400 dark:text-gray-500 text-[10px] mt-2 mb-8 uppercase tracking-wide">Inicie o planejamento da sua primeira trilha corporativa</p><button onClick={startNewModality} className="px-8 py-3 rounded-full bg-[#c8921a] text-white text-[10px] font-normal uppercase tracking-wide shadow-xl shadow-[#c8921a]/20 hover:scale-105 transition-all">Criar Primeiro Registro</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

