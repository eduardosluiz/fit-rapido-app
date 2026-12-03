import { hasActiveTrial } from '../../utils/trialAccess';
import { canAccessRecipeContent } from '../../utils/recipeAccess';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Animated,
  ActivityIndicator,
  TextInput,
  Image,
  useWindowDimensions,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { api, Receita, getImageUrl } from '../../services/api';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import colors, { mobileSpacing } from '../../constants/colors';
import fonts from '../../constants/fonts';
import AppBackground from '../../components/AppBackground';
import ReceitaCardAnimated from '../../components/ReceitaCardAnimated';
import BackButton from '../../components/BackButton';
import BuscaAvancada, { BuscaFilters } from '../../components/BuscaAvancada';

interface Categoria {
  id: string;
  nome: string;
  slug: string;
  ativa?: boolean;
  imagem_url?: string;
}

export default function ReceitasScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const onlyFree = route.name === 'ReceitasFree';
  const { width: windowWidth } = useWindowDimensions();
  const { user } = useAuth();
  
  const params = route.params as { 
    searchQuery?: string;
    categoriaId?: string;
    categoriaNome?: string;
    semGluten?: boolean;
    semLactose?: boolean;
    onlyIneditas?: boolean;
    onlyPopulares?: boolean;
    onlyMaisFavoritadas?: boolean;
    onlyAte10Minutos?: boolean;
    tempoMaximo?: number;
    ingrediente?: string;
    proteinasMin?: number;
    lowCarb?: boolean;
  } | undefined;

  const trialActive = hasActiveTrial(user) && !canAccessRecipeContent(user, { is_free: false });
  const [trialRecipes, setTrialRecipes] = useState<Receita[]>([]);
  const [receitas, setReceitas] = useState<Receita[]>([]);
  const [receitasPopulares, setReceitasPopulares] = useState<Receita[]>([]);
  const [receitasRapidas, setReceitasRapidas] = useState<Receita[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState(params?.searchQuery || '');
  const [selectedCategoria, setSelectedCategoria] = useState<string | null>(params?.categoriaId || null);
  const [buscaAvancadaVisible, setBuscaAvancadaVisible] = useState(false);
  const [onlyIneditas, setOnlyIneditas] = useState(params?.onlyIneditas || false);
  const [onlyPopulares, setOnlyPopulares] = useState(params?.onlyPopulares || false);
  const [onlyMaisFavoritadas, setOnlyMaisFavoritadas] = useState(params?.onlyMaisFavoritadas || false);
  const [onlyAte10Minutos, setOnlyAte10Minutos] = useState(params?.onlyAte10Minutos || false);
  const [resetSequence, setResetSequence] = useState(0);
  const [filtrosBusca, setFiltrosBusca] = useState<BuscaFilters>(() => {
    const initial: BuscaFilters = {};
    if (params?.semGluten) initial.semGluten = true;
    if (params?.semLactose) initial.semLactose = true;
    if (params?.tempoMaximo) initial.tempoMaximo = params.tempoMaximo;
    if (params?.ingrediente) initial.ingrediente = params.ingrediente;
    if (params?.proteinasMin) initial.proteinasMin = params.proteinasMin;
    if (params?.lowCarb) initial.lowCarb = true;
    if (params?.categoriaId) initial.categoria = params.categoriaId;
    return initial;
  });
  
  const lastRequestTimeRef = useRef<number>(0);
  const lastProcessedParamsRef = useRef<string>('');
  
  // Novos estados para funcionalidades solicitadas
  const [filterMode, setFilterMode] = useState<'todos' | 'populares' | 'rapidas'>('todos');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const flatListRef = useRef<FlatList>(null);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(30)).current;
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCategoryNameRef = useRef<string | null>(null);
  
  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: false }),
      Animated.timing(translateY, { toValue: 0, duration: 600, useNativeDriver: false }),
    ]).start();
    
    return () => {
      if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    };
  }, []);
  
  useEffect(() => {
    const params = route.params as { 
      searchQuery?: string;
      categoriaId?: string;
      categoriaNome?: string;
      semGluten?: boolean;
      semLactose?: boolean;
      onlyIneditas?: boolean;
      onlyPopulares?: boolean;
      onlyMaisFavoritadas?: boolean;
      onlyAte10Minutos?: boolean;
      resetFiltersKey?: number;
      tempoMaximo?: number;
      ingrediente?: string;
      proteinasMin?: number;
      lowCarb?: boolean;
    } | undefined;
    
    const paramsStr = JSON.stringify(params || {});
    if (paramsStr === lastProcessedParamsRef.current) {
      return;
    }
    lastProcessedParamsRef.current = paramsStr;
    
    if (params) {
      if (params.searchQuery !== undefined) {
        setSearchText(params.searchQuery);
      } else {
        setSearchText('');
      }
      
      if (params.categoriaId !== undefined) {
        setSelectedCategoria(params.categoriaId);
      } else if (params.categoriaNome !== undefined) {
        if (categorias.length > 0) {
          const found = categorias.find((c: any) => 
            c.nome.toLowerCase().includes(params.categoriaNome!.toLowerCase())
          );
          if (found) {
            setSelectedCategoria(found.id);
          } else {
            setSelectedCategoria(null);
          }
        } else {
          pendingCategoryNameRef.current = params.categoriaNome;
        }
      } else {
        setSelectedCategoria(null);
      }
      
      setOnlyIneditas(params.onlyIneditas || false);
      setOnlyPopulares(params.onlyPopulares || false);
      setOnlyMaisFavoritadas(params.onlyMaisFavoritadas || false);
      setOnlyAte10Minutos(params.onlyAte10Minutos || false);
      setFilterMode('todos');
      if (params.resetFiltersKey !== undefined) {
        setResetSequence((current) => current + 1);
      }

      const newFilters: BuscaFilters = {};
      if (params.semGluten) newFilters.semGluten = true;
      if (params.semLactose) newFilters.semLactose = true;
      if (params.tempoMaximo) newFilters.tempoMaximo = params.tempoMaximo;
      if (params.ingrediente) newFilters.ingrediente = params.ingrediente;
      if (params.proteinasMin) newFilters.proteinasMin = params.proteinasMin;
      if (params.lowCarb) newFilters.lowCarb = true;
      if (params.categoriaId) newFilters.categoria = params.categoriaId;
      setFiltrosBusca(newFilters);
    }
  }, [route.params, categorias]);

  const loadCategorias = useCallback(async () => {
    try {
      const data = await api.getCategorias();
      const activeCats = data.filter((cat: any) => cat.ativa !== false);
      const priority = ['cafe da manha', 'almoco', 'lanches', 'jantar'];
      const rank = (name: string) => {
        const normalized = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
        const index = priority.indexOf(normalized);
        return index < 0 ? priority.length : index;
      };
      setCategorias([...activeCats].sort((a, b) => rank(a.nome) - rank(b.nome)));
      
      if (pendingCategoryNameRef.current) {
        const found = activeCats.find((c: any) => 
          c.nome.toLowerCase().includes(pendingCategoryNameRef.current!.toLowerCase())
        );
        if (found) {
          setSelectedCategoria(found.id);
        }
        pendingCategoryNameRef.current = null;
      }
    } catch (error) {
      console.error('Erro ao carregar categorias:', error);
    }
  }, []);

  const loadReceitas = useCallback(async (currentSearch = searchText, pageNum = 1) => {
    const requestTime = ++lastRequestTimeRef.current;
    try {
      if (pageNum === 1) {
        setLoading(true);
        setLoadError(null);
      }
      else setLoadingMore(true);

      const params: any = { page: pageNum, limit: 15 };
      if (onlyFree) params.onlyFree = true;
      if (currentSearch.trim()) params.search = currentSearch.trim();
      if (selectedCategoria) params.categoria = selectedCategoria;
      
      if (onlyIneditas) params.onlyIneditas = true;
      if (onlyPopulares) params.onlyPopulares = true;
      if (onlyMaisFavoritadas) params.onlyMaisFavoritadas = true;
      
      // Aplicar filtros da busca avançada
      if (filtrosBusca.nome) {
        params.nome = filtrosBusca.nome;
      }
      if (filtrosBusca.ingrediente) {
        params.ingrediente = filtrosBusca.ingrediente;
      }
      if (filtrosBusca.proteinasMin) params.proteinasMin = filtrosBusca.proteinasMin;
      if (filtrosBusca.tempoMaximo) params.tempoMaximo = filtrosBusca.tempoMaximo;
      if (filtrosBusca.semLactose) params.semLactose = true;
      if (filtrosBusca.semGluten) params.semGluten = true;
      if (filtrosBusca.lowCarb) params.lowCarb = true;
      if (onlyAte10Minutos) params.tempoMaximo = Math.min(filtrosBusca.tempoMaximo || 10, 10);



      const [response, freeResponse] = await Promise.all([
        api.getReceitas(params),
        trialActive && !onlyFree && pageNum === 1 ? api.getReceitas({ ...params, onlyFree: true, page: 1, limit: 15 }).catch(() => []) : Promise.resolve(null),
      ]);
      
      if (requestTime !== lastRequestTimeRef.current) {
        return;
      }
      
      if (pageNum === 1) setTrialRecipes(freeResponse ? (Array.isArray(freeResponse) ? freeResponse : freeResponse.data || []) : []);
      const isPaginated = !Array.isArray(response) && response && response.data;
      const todasReceitasRaw = isPaginated ? response.data : (Array.isArray(response) ? response : []);
      const totalPages = isPaginated ? response.totalPages : 1;
      
      let receitasAtivas = todasReceitasRaw.filter((r: any) => r && r.ativa);
      
      if (pageNum === 1) {
        setReceitas(receitasAtivas);
        
        // Calculamos apenas prévias para os carrosséis horizontais
        const populares = receitasAtivas
          .filter((r: any) => r.destaque_popular === true)
          .sort((a: any, b: any) => b.avaliacao - a.avaliacao);
        setReceitasPopulares(populares.slice(0, 8));

        const rapidas = receitasAtivas
          .filter((r: any) => (r.tempo_preparo || 0) <= 10);
        setReceitasRapidas(rapidas.slice(0, 8));
      } else {
        setReceitas(prev => {
          const newItems = receitasAtivas.filter((r: any) => !prev.some(p => p.id === r.id));
          return [...prev, ...newItems];
        });
      }
      
      setHasMore(pageNum < totalPages || (!isPaginated && receitasAtivas.length === 15));
      setPage(pageNum);
      
    } catch (error) {
      console.error('Erro ao carregar receitas:', error);
      if (requestTime === lastRequestTimeRef.current && pageNum === 1) {
        setReceitas([]);
        setHasMore(false);
        setLoadError('Não foi possível carregar as receitas. Verifique sua conexão e tente novamente.');
      }
    } finally {
      if (requestTime === lastRequestTimeRef.current) { setLoading(false); setLoadingMore(false); }
    }
  }, [searchText, selectedCategoria, user?.subscription_tier, trialActive, onlyFree, filtrosBusca, onlyIneditas, onlyPopulares, onlyMaisFavoritadas, onlyAte10Minutos]);

  const loadMore = () => {
    if (receitas.length > 0 && !loadError && !loadingMore && hasMore && !loading && filterMode === 'todos') {
      loadReceitas(searchText, page + 1);
    }
  };

  useEffect(() => { loadCategorias(); }, [loadCategorias]);
  
  // Use effect apenas para carregar inicialmente ou quando a categoria/filtros/atalhos mudarem
  useEffect(() => { 
    loadReceitas(searchText, 1); 
  }, [selectedCategoria, filtrosBusca, user?.subscription_tier, trialActive, onlyFree, onlyIneditas, onlyPopulares, onlyMaisFavoritadas, onlyAte10Minutos, resetSequence]);

  const latestLoadRecipes = useRef(loadReceitas);
  latestLoadRecipes.current = loadReceitas;

  const handleSearchTextChange = (text: string) => {
    ++lastRequestTimeRef.current;
    setSearchText(text);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      latestLoadRecipes.current(text, 1);
    }, 600);
  };

  const handleScroll = (event: any) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    setShowBackToTop(offsetY > 400);
  };

  const scrollToTop = () => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const handleViewAll = (mode: 'populares' | 'rapidas') => {
    setFilterMode(mode);
    // Rolar até o início da seção de todas as receitas (grid)
    setTimeout(() => {
      flatListRef.current?.scrollToIndex({ index: 0, viewOffset: 100, animated: true });
    }, 100);
  };

  const renderReceitaCard = (item: Receita, isHorizontal = false, compact = false) => (
    <ReceitaCardAnimated 
      key={item.id} 
      item={item} 
      isHorizontal={isHorizontal} 
      compact={compact}
      onPress={() => (navigation as any).navigate('ReceitaDetail', { receitaId: item.id })} 
    />
  );

  const isShortcutFilter = onlyFree || onlyIneditas || onlyPopulares || onlyMaisFavoritadas || onlyAte10Minutos;
  const hasSearchFilters = Boolean(searchText.trim() || selectedCategoria || Object.values(filtrosBusca).some(value => value !== undefined && value !== false && value !== ''));
  const shortcutTitle = onlyFree ? 'Receitas Free' : onlyIneditas
    ? 'Receitas inéditas'
    : onlyPopulares
      ? 'Mais acessadas'
      : onlyAte10Minutos
        ? 'Até 10 minutos'
        : onlyMaisFavoritadas
          ? 'Favoritas de vocês'
          : null;

  const renderHeader = () => (
    <View style={{ paddingBottom: mobileSpacing.sectionHeaderToContent }}>
      <View style={styles.headerContainer}>
        <View style={[styles.headerRow, onlyFree && { justifyContent: 'flex-start', gap: 12 }]}>
          {onlyFree && <BackButton onPress={() => navigation.goBack()} />}
          <Text style={styles.headerTitle}>{shortcutTitle || 'Receitas'}</Text>
        </View>
        <View style={styles.headerDivider} />
      </View>

      <View style={styles.searchRow}>
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar receitas..."
            placeholderTextColor={colors.textMuted}
            value={searchText}
            onChangeText={handleSearchTextChange}
          />
        </View>
        <TouchableOpacity style={styles.filterButton} onPress={() => (navigation as any).navigate('Glossario')} activeOpacity={0.7}>
          <Ionicons name="book-outline" size={24} color="#ffffff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.filterButton} onPress={() => setBuscaAvancadaVisible(true)} activeOpacity={0.7}>
          <Ionicons name="options-outline" size={24} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <BuscaAvancada 
        visible={buscaAvancadaVisible}
        onClose={() => setBuscaAvancadaVisible(false)}
        onSearch={(filters) => {
          setFilterMode('todos');
          setOnlyIneditas(false);
          setOnlyPopulares(false);
          setOnlyMaisFavoritadas(false);
          setOnlyAte10Minutos(false);
          setFiltrosBusca(filters);
          setSelectedCategoria(filters.categoria || null);
          setSearchText('');
        }}
        initialFilters={filtrosBusca}
        availableCategories={categorias}
      />

      {categorias.length > 0 && (
        <View style={styles.filtersContainer}>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={categorias}
            keyExtractor={c => c.id}
            contentContainerStyle={styles.filtersContent}
            extraData={selectedCategoria}
            ListHeaderComponent={
              <TouchableOpacity
                style={[styles.filterChip, { flex: 1 }, selectedCategoria === null && styles.filterChipActive]}
                onPress={() => {
                  setSelectedCategoria(null);
                  setFilterMode('todos');
                }}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Todas as Receitas"
                accessibilityState={{ selected: selectedCategoria === null }}
              >
                <View style={styles.filterChipOverlay}>
                  <Text style={[styles.filterChipText, selectedCategoria === null && styles.filterChipTextActive]}>
                    Todas as Receitas
                  </Text>
                </View>
              </TouchableOpacity>
            }
            renderItem={({ item: cat }) => {
              const isActive = selectedCategoria === cat.id;
              return (
                <TouchableOpacity
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                  onPress={() => {
                    setSelectedCategoria(cat.id);
                    setFilterMode('todos'); 
                  }}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={cat.nome}
                  accessibilityState={{ selected: isActive }}
                >
                  {cat.imagem_url ? (
                    <Image
                      source={{ uri: getImageUrl(cat.imagem_url) || '' }}
                      style={styles.filterChipImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.filterChipImage, { backgroundColor: '#333' }]} />
                  )}
                  <View style={styles.filterChipOverlay}>
                    <Text
                      style={[styles.filterChipText, isActive && styles.filterChipTextActive]}
                      android_hyphenationFrequency="none"
                      textBreakStrategy="simple"
                    >
                      {cat.nome}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
          {categorias.length > 2 && (
            <View style={styles.scrollIndicator}>
              <Ionicons name="arrow-forward" size={16} color="rgba(231,196,138,0.6)" />
            </View>
          )}
        </View>
      )}

      {!onlyFree && trialActive && trialRecipes.some(item => canAccessRecipeContent(user, item)) && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeading}>
              <View style={styles.titleWithIcon}>
                <Ionicons name="gift-outline" size={12} color={colors.primary} />
                <Text style={styles.sectionTitle}>Liberadas para você experimentar</Text>
              </View>
              <View style={styles.sectionTitleUnderline} />
            </View>
            <TouchableOpacity accessibilityRole="button" onPress={() => (navigation as any).navigate('ReceitasFree')}>
              <Text style={styles.seeAllText}>Ver todas</Text>
            </TouchableOpacity>
          </View>
          <FlatList horizontal showsHorizontalScrollIndicator={false}
            data={trialRecipes.filter(item => canAccessRecipeContent(user, item))}
            keyExtractor={item => 'trial-' + item.id}
            contentContainerStyle={styles.horizontalScroll}
            renderItem={({ item }) => renderReceitaCard(item, true)} />
        </View>
      )}
      {!isShortcutFilter && !hasSearchFilters && receitasPopulares.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeading}>
              <View style={styles.titleWithIcon}>
                <Ionicons name="star" size={12} color={colors.primary} />
                <Text style={styles.sectionTitle}>Populares</Text>
              </View>
              <View style={styles.sectionTitleUnderline} />
            </View>
            <TouchableOpacity onPress={() => handleViewAll('populares')}>
              <Text style={styles.seeAllText}>Ver todas</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={receitasPopulares}
            keyExtractor={r => `pop-${r.id}`}
            contentContainerStyle={[styles.horizontalScroll, receitasPopulares.length === 1 && styles.singleCardContent]}
            renderItem={({ item }) => renderReceitaCard(item, true)}
          />

        </View>
      )}

      {!isShortcutFilter && !hasSearchFilters && receitasRapidas.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeading}>
              <View style={styles.titleWithIcon}>
                <Ionicons name="flash" size={12} color="#FFD700" />
                <Text style={styles.sectionTitle}>Em 10 Minutos</Text>
              </View>
              <View style={styles.sectionTitleUnderline} />
            </View>
            <TouchableOpacity onPress={() => handleViewAll('rapidas')}>
              <Text style={styles.seeAllText}>Ver todas</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={receitasRapidas}
            keyExtractor={r => `fast-${r.id}`}
            contentContainerStyle={[styles.horizontalScroll, receitasRapidas.length === 1 && styles.singleCardContent]}
            renderItem={({ item }) => renderReceitaCard(item, true)}
          />

        </View>
      )}

      <View style={styles.sectionHeader}>
        <View style={styles.sectionHeading}>
          <View style={styles.titleWithIcon}>
            <Ionicons name="restaurant" size={12} color={colors.primary} />
            <Text style={styles.sectionTitle}>
              {hasSearchFilters ? 'Resultados da busca' : onlyFree ? 'Receitas Free' : onlyIneditas ? 'Inéditas' : onlyPopulares ? 'Mais acessadas' : onlyAte10Minutos ? 'Até 10 minutos' : onlyMaisFavoritadas ? 'Selecionadas e mais favoritadas' : filterMode === 'populares' ? 'Populares' : filterMode === 'rapidas' ? 'Receitas de 10 min' : 'Todas as Receitas'}
            </Text>
          </View>
          <View style={styles.sectionTitleUnderline} />
        </View>
        {filterMode !== 'todos' && (
          <TouchableOpacity onPress={() => setFilterMode('todos')}>
            <Text style={[styles.seeAllText, { color: colors.textSecondary }]}>Limpar</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  // Lógica de exibição final (Grid)
  // Agora filtramos dinamicamente a partir da lista 'receitas' que já respeita categoria e busca
  const displayReceitas = React.useMemo(() => {
    if (filterMode === 'populares') {
      return receitas
        .filter(r => r.destaque_popular === true)
        .sort((a,b) => (b.avaliacao || 0) - (a.avaliacao || 0));
    }
    if (filterMode === 'rapidas') {
      return receitas.filter(r => (r.tempo_preparo || 0) <= 10);
    }
    return receitas;
  }, [receitas, filterMode]);

  return (
    <AppBackground>
      <SafeAreaView style={styles.container}>
        <FlatList
          refreshing={refreshing}
          onRefresh={() => {
            api.clearCatalogCache();
            setRefreshing(true);
            void loadReceitas(searchText, 1).finally(() => setRefreshing(false));
          }}
          ref={flatListRef}
          key="grid-2-columns"
          data={displayReceitas}
          keyExtractor={item => `grid-${item.id}`}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          ListHeaderComponent={renderHeader()}
          renderItem={({ item }) => (
            <View style={{ width: (windowWidth - mobileSpacing.pageGutter * 2 - mobileSpacing.cardGap) / 2 }}>
              {renderReceitaCard(item, false, true)}
            </View>
          )}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: 20 }} />
            ) : null
          }
          ListEmptyComponent={!loading ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>
                {loadError || (onlyIneditas
                  ? 'Nenhuma receita inédita encontrada'
                  : onlyPopulares
                    ? 'Nenhuma receita popular encontrada'
                    : onlyAte10Minutos
                      ? 'Nenhuma receita de até 10 minutos encontrada'
                      : onlyMaisFavoritadas
                        ? 'Nenhuma receita favorita encontrada'
                        : 'Nenhuma receita encontrada')}
              </Text>
              {loadError ? (
                <TouchableOpacity style={styles.retryButton} onPress={() => loadReceitas(searchText, 1)}>
                  <Text style={styles.retryButtonText}>Tentar novamente</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />}
        />

        {showBackToTop && (
          <TouchableOpacity 
            style={styles.backToTopButton} 
            onPress={scrollToTop}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-up" size={24} color="#000" />
          </TouchableOpacity>
        )}
      </SafeAreaView>
    </AppBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerContainer: {
    paddingHorizontal: mobileSpacing.pageGutter,
    marginTop: 30,
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  headerTitle: { 
    fontSize: 24, 
    fontFamily: fonts.title, 
    color: '#E7C48A', 
  },
  headerDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    width: '100%',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: mobileSpacing.pageGutter,
    marginTop: 5,
    marginBottom: mobileSpacing.controlToContent,
    gap: 10,
  },
  searchContainer: { 
    flex: 1,
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: 'rgba(15,15,15,0.75)',
    paddingHorizontal: 15, 
    height: 50, 
    borderRadius: 16, 
    borderWidth: 1.2,
    borderColor: 'rgba(231,196,138,0.35)'
  },
  filterButton: {
    width: 50,
    height: 50,
    backgroundColor: 'rgba(15,15,15,0.75)',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: 'rgba(231,196,138,0.35)',
  },
  searchInput: { flex: 1, color: '#fff', marginLeft: 10, fontSize: 14, outlineStyle: 'none' as any },
  filtersContainer: { marginBottom: mobileSpacing.section },
  filtersContent: { paddingHorizontal: mobileSpacing.pageGutter },
  filterChip: {
    width: 112,
    minHeight: 80,
    borderRadius: 16,
    backgroundColor: colors.cardBackground,
    borderWidth: 1.2,
    borderColor: 'rgba(231,196,138,0.3)',
    marginRight: 8,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  filterChipActive: {
    borderColor: '#c8921a',
    borderWidth: 2,
    shadowColor: '#c8921a',
    shadowOpacity: 0.8,
  },
  filterChipImage: { width: '100%', height: '100%', position: 'absolute' },
  filterChipOverlay: {
    flex: 1,
    width: '100%',
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 12,
  },
  filterChipText: {
    fontSize: 11,
    lineHeight: 16,
    color: '#ffffff',
    fontFamily: fonts.bold,
    textAlign: 'center',
  },
  filterChipTextActive: {
    color: '#c8921a',
  },
  section: { marginBottom: mobileSpacing.section },
  sectionHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    paddingHorizontal: mobileSpacing.pageGutter,
    marginBottom: mobileSpacing.sectionHeaderToContent,
    alignItems: 'center' 
  },
  seeAllText: {
    fontSize: 12,
    color: colors.primary,
    fontFamily: fonts.body,
  },
  titleWithIcon: { flexDirection: 'row', alignItems: 'center' },
  sectionHeading: { alignSelf: 'flex-start' },
  sectionTitle: { fontSize: 11, fontFamily: fonts.body, color: '#fff', marginLeft: 4, marginBottom: 4 },
  sectionTitleUnderline: { height: 2, backgroundColor: colors.primary, width: '100%', borderRadius: 1 },
  horizontalScroll: { paddingHorizontal: mobileSpacing.pageGutter, gap: mobileSpacing.cardGap },
  singleCardContent: { flexGrow: 1, justifyContent: 'center' },
  list: { paddingBottom: 40 },
  gridRow: { paddingHorizontal: mobileSpacing.pageGutter, gap: mobileSpacing.cardGap },
  emptyContainer: { padding: 40, alignItems: 'center' },
  emptyText: { color: '#666', fontSize: 14 },
  retryButton: { marginTop: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.primary,
    paddingHorizontal: 18, paddingVertical: 10 },
  retryButtonText: { color: colors.primary, fontFamily: fonts.bodySemiBold, fontSize: 12 },
  scrollIndicator: {
    alignItems: 'flex-end',
    paddingRight: 14,
    marginTop: 6,
    marginBottom: 6,
  },
  backToTopButton: {
    position: 'absolute',
    bottom: 30,
    right: 20,
    width: 45,
    height: 45,
    borderRadius: 22.5,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
});
