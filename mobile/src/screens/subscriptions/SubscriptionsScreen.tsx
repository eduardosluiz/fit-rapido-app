import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
  AppState,
} from 'react-native';
import Purchases, { PurchasesPackage } from 'react-native-purchases';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { api } from '../../services/api';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, fonts } from '../../theme'; // Importar do tema se disponível, senão usaremos valores locais
import { mobileSpacing } from '../../constants/colors';
import BackButton from '../../components/BackButton';
import { configurePurchases } from '../../services/purchases';
import { PaymentMode, packagesForSubscriptions, paymentChoices, renewalText, sameQuote } from '../../services/subscriptionOptions';

// Se os imports acima falharem devido ao caminho, usaremos os backups manuais abaixo

interface PlanPeriod {
  periodo: string;
  periodoDisplay: string;
  precoTotal: number;
  precoMensal: number;
  descontoPercentual: number;
  meses: number;
}

interface Plan {
  tier: string;
  nome: string;
  descricao: string;
  beneficios: string[];
  periodos: PlanPeriod[];
}

function DaiReceitasBenefits() {
  return (
    <View style={styles.daiReceitasContainer}>
      <Text style={styles.daiReceitasTitle}>O que você encontra no Dai+ Receitas:</Text>

      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>🍴 +200 receitas</Text>
        <Text style={styles.daiItemSub}>Receitas práticas e saudáveis para todos os momentos.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>✨ Conteúdo sempre atualizado</Text>
        <Text style={styles.daiItemSub}>🆕 Receitas inéditas todos os meses</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>🔄 Substituições de ingredientes</Text>
        <Text style={styles.daiItemSub}>Opções para adaptar as receitas de acordo com o que você tem em casa ou prefere consumir.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>📊 Macros estimados</Text>
        <Text style={styles.daiItemSub}>Informações nutricionais estimadas para facilitar suas escolhas.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>👩🏻‍🍳 Dicas de preparo</Text>
        <Text style={styles.daiItemSub}>Truques e orientações para deixar suas receitas ainda mais fáceis.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>⏱️ Tempo médio de preparo</Text>
        <Text style={styles.daiItemSub}>Saiba quanto tempo você vai precisar para preparar cada receita.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>🎥 Vídeos explicativos</Text>
        <Text style={styles.daiItemSub}>Veja o passo a passo de algumas receitas.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>🔎 Encontre sua receita com facilidade</Text>
        <Text style={styles.daiItemSub}>Busque por categorias como pré-treino, pós-treino e lanche ou pesquise diretamente por palavras-chave, como frango, morango e chocolate.</Text>
      </View>
    </View>
  );
}

function DaiTreinosBenefits() {
  return (
    <View style={styles.daiTreinosContainer}>
      <Text style={styles.daiTreinosTitle}>O que você encontra no Dai + Treinos com Camilla Padilha 💪</Text>
      <Text style={styles.specialistText}>Especialista em Treinamento Feminino</Text>
      <Text style={styles.trainingIntro}>
        Treinos pensados para mulheres que buscam um corpo mais slim e definido, com estratégia e praticidade.
      </Text>

      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>📈 Chega de treinos aleatórios!</Text>
        <Text style={styles.daiItemSub}>
          Planilhas para casa ou academia com progressão inteligente de carga, volume e intensidade. Conforme você evolui, seus treinos também evoluem. Todos os exercícios contam com vídeos de execução e opções de substituição.
        </Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>🏋🏻‍♀️ Do iniciante ao avançado</Text>
        <Text style={styles.daiItemSub}>Treine de acordo com o seu nível e progrida no seu ritmo.</Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>⏱️ Treinos guiados de 10, 15, 20 e 30 minutos</Text>
        <Text style={styles.daiItemSub}>
          Pernas, glúteos, abdômen, superiores, corpo todo e condicionamento. É só dar o play e treinar comigo!
        </Text>
      </View>
      <View style={styles.daiItem}>
        <Text style={styles.daiItemHeader}>✨ Novos treinos todos os meses</Text>
      </View>

      <View style={styles.trainingClosing}>
        <Text style={styles.trainingClosingText}>Eu organizo a estratégia. Você abre o app e treina.</Text>
        <Text style={styles.trainingFormula}>Treino certo + progressão + consistência = resultado.</Text>
      </View>
    </View>
  );
}

export default function SubscriptionsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const recommendedTier = (route.params as { recommendedTier?: string } | undefined)?.recommendedTier;
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  useEffect(() => {
    if (recommendedTier === 'premium' || recommendedTier === 'premium_fit') setSelectedPlan(recommendedTier);
  }, [recommendedTier]);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState<{
    active: boolean;
    tier: string;
    expiresAt: Date | null;
  } | null>(null);
  const [storePackages, setStorePackages] = useState<PurchasesPackage[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('upfront');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [plansData, status] = await Promise.all([
        api.getSubscriptionPlans(),
        api.getSubscriptionStatus().catch(() => null),
      ]);
      setPlans(plansData.plans);
      if (status) {
        setSubscriptionStatus(status);
        updateUser({
          subscription_tier: !status.active && ['premium', 'premium_fit'].includes(status.tier) ? 'none' : status.tier,
          subscription_expires_at: status.expiresAt,
        });
      }

      if (Platform.OS !== 'web' && await configurePurchases()) {
        try {
          const offerings = await Purchases.getOfferings();
          setStorePackages(packagesForSubscriptions(offerings));
        } catch (error) {
          console.warn('Produtos da loja ainda não disponíveis:', error);
        }
      }
    } catch (error: any) {
      console.error('Erro ao carregar planos:', error);
      Alert.alert('Erro', 'Não foi possível carregar os planos disponíveis.');
    } finally {
      setLoading(false);
    }
  };

  const handlePurchase = async (planTier: string, periodo: string) => {
    try {
      setLoading(true);
      
      const productId = `${planTier.toLowerCase()}_${periodo.toLowerCase()}`;
      
      if (Platform.OS === 'web') {
         Alert.alert(
           'Plataforma Web',
           'As compras na plataforma web serão disponibilizadas em breve via Pix/Cartão.',
           [{ text: 'OK', onPress: () => setLoading(false) }]
         );
         return;
      }

      if (!(await configurePurchases())) {
        Alert.alert('Assinaturas indisponíveis', 'A loja ainda não foi configurada para esta versão do aplicativo.');
        return;
      }
      
      if (!user?.id) throw new Error('Entre na sua conta para assinar.');
      await Purchases.logIn(user.id);
      const offerings = await Purchases.getOfferings();
      
      const months = plans.find(p => p.tier === planTier)?.periodos.find(p => p.periodo === periodo)?.meses;
      if (!months) throw new Error('Selecione novamente o período.');
      const displayed = paymentChoices(storePackages, productId, months, Platform.OS).find(c => c.mode === paymentMode);
      const freshPackages = packagesForSubscriptions(offerings);
      const choice = paymentChoices(freshPackages, productId, months, Platform.OS).find(c => c.mode === paymentMode);
      if (!displayed || !choice || !sameQuote(displayed, choice)) {
        setStorePackages(freshPackages);
        Alert.alert('Opções atualizadas', 'A disponibilidade ou o preço mudou. Confira os valores e selecione novamente antes de comprar.');
        return;
      }
      {
        const { customerInfo } = choice.option
          ? await Purchases.purchaseSubscriptionOption(choice.option)
          : await Purchases.purchasePackage(choice.package);

        const hasPremium = Boolean(
          customerInfo.entitlements.active.premium ||
          customerInfo.entitlements.active.premium_fit
        );
        if (hasPremium) {
          const purchasedTier = customerInfo.entitlements.active.premium_fit
            ? 'premium_fit'
            : 'premium';
          const synced = await waitForSubscriptionSync(purchasedTier);
          if (!synced) {
            Alert.alert('Compra recebida', 'Sua compra foi confirmada pela loja. A liberação do acesso está sendo sincronizada; aguarde um momento e abra esta tela novamente.');
            return;
          }
          Alert.alert('Sucesso!', 'Sua assinatura foi ativada com sucesso. Aproveite o Fit & Rápido Premium!');
        }
      }
    } catch (error: any) {
      if (!error.userCancelled) {
        Alert.alert('Erro', error.message || 'Erro ao processar compra');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async () => {
    try {
      setLoading(true);
      if (Platform.OS === 'web') {
        Alert.alert('Plataforma Web', 'Restauração indisponível na web.', [{ text: 'OK', onPress: () => setLoading(false) }]);
        return;
      }

      if (!(await configurePurchases())) {
        Alert.alert('Assinaturas indisponíveis', 'A loja ainda não foi configurada para esta versão do aplicativo.');
        return;
      }
      
      if (!user?.id) throw new Error('Entre na sua conta para restaurar compras.');
      await Purchases.logIn(user.id);
      const customerInfo = await Purchases.restorePurchases();
      if (customerInfo.entitlements.active.premium || customerInfo.entitlements.active.premium_fit) {
        const restoredTier = customerInfo.entitlements.active.premium_fit
          ? 'premium_fit'
          : 'premium';
        const synced = await waitForSubscriptionSync(restoredTier);
        if (!synced) {
          Alert.alert('Assinatura encontrada', 'Estamos sincronizando seu acesso. Aguarde um momento e abra esta tela novamente.');
          return;
        }
        Alert.alert('Acesso atualizado', 'Sua assinatura ativa foi reconhecida. Restaurar não cancela nem reativa a renovação e não gera uma nova cobrança.');
      } else {
        await loadData();
        Alert.alert('Nenhuma assinatura ativa', 'Não encontramos uma assinatura ativa na conta da loja. Restaurar não renova assinaturas expiradas nem desfaz cancelamentos.');
      }
    } catch (error: any) {
      Alert.alert('Erro', error.message || 'Erro ao restaurar compras');
    } finally {
      setLoading(false);
    }
  };

  const formatPrice = (price: number) => {
    return `R$ ${price.toFixed(2).replace('.', ',')}`;
  };

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') {
        api.getSubscriptionStatus().then(status => {
          setSubscriptionStatus(status);
          updateUser({
            subscription_tier: !status.active && ['premium', 'premium_fit'].includes(status.tier) ? 'none' : status.tier,
            subscription_expires_at: status.expiresAt,
          });
        }).catch(() => {});
      }
    });
    return () => listener.remove();
  }, []);

  const openStorePage = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('Não foi possível abrir a página', `Tente novamente ou acesse: ${url}`);
    }
  };

  const handleManageSubscription = async () => {
    if (Platform.OS !== 'ios') {
      await openStorePage('https://play.google.com/store/account/subscriptions');
      return;
    }
    try {
      if (!(await configurePurchases())) throw new Error('Loja indisponível');
      await Purchases.showManageSubscriptions();
      await loadData();
    } catch {
      Alert.alert('Não foi possível abrir as assinaturas', 'Tente novamente. O gerenciamento precisa ser aberto pela tela da Apple dentro do aplicativo.');
    }
  };

  const waitForSubscriptionSync = async (expectedTier: string) => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const status = await api.getSubscriptionStatus().catch(() => null);
      if (status?.active && status.tier === expectedTier) {
        setSubscriptionStatus(status);
        updateUser({
          subscription_tier: status.tier,
          subscription_expires_at: status.expiresAt,
        });
        return true;
      }
      await new Promise(resolve => setTimeout(resolve, 800));
    }

    await loadData();
    return false;
  };

  const formatStorePrice = (price: number, currencyCode: string) => {
    try {
      return new Intl.NumberFormat(undefined, { style: 'currency', currency: currencyCode }).format(price);
    } catch {
      return formatPrice(price);
    }
  };

  const getCurrentPlan = () => {
    if (!subscriptionStatus?.active) return null;
    return plans.find(p => p.tier === subscriptionStatus.tier);
  };

  const currentPlan = getCurrentPlan();

  if (loading && plans.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#c8921a" />
          <Text style={styles.loadingText}>Carregando planos...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <BackButton onPress={() => navigation.goBack()} />
        <Text style={styles.headerTitle}>Assinaturas</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Status atual */}
        {subscriptionStatus?.active && currentPlan && (
          <View style={styles.currentPlanCard}>
            <View style={styles.currentPlanHeader}>
              <Text style={styles.currentPlanTitle}>Plano Atual</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{currentPlan.nome.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={styles.currentPlanDesc}>{currentPlan.descricao}</Text>
            {subscriptionStatus.expiresAt && (
              <Text style={styles.currentPlanExpiry}>
                Válido até: {new Date(subscriptionStatus.expiresAt).toLocaleDateString('pt-BR')}
              </Text>
            )}
          </View>
        )}

        {!subscriptionStatus?.active && (
          <View style={styles.infoCard}>
            <View style={styles.infoTitleRow}>
              <View style={styles.infoIcon}>
                <Ionicons name="diamond-outline" size={15} color="#e5a93d" />
              </View>
              <Text style={styles.infoTitle}>Escolha seu plano</Text>
            </View>
            <Text style={styles.infoText}>
              Desbloqueie todo o conteúdo premium e tenha acesso a receitas e treinos exclusivos.
            </Text>
          </View>
        )}

        {/* Planos */}
        <View style={styles.plansContainer}>
          {[...plans].sort((a, b) => Number(b.tier === recommendedTier) - Number(a.tier === recommendedTier)).map((plan) => {
            const isCurrentPlan = subscriptionStatus?.tier === plan.tier && subscriptionStatus?.active;
            const isPremiumFit = plan.tier === 'premium_fit';
            const selectedMonths = plan.periodos.find(p => p.periodo === selectedPeriod)?.meses || 1;
            const selectedChoice = selectedPlan === plan.tier
              ? paymentChoices(storePackages, `${plan.tier}_${selectedPeriod}`, selectedMonths, Platform.OS).find(c => c.mode === paymentMode)
              : undefined;

            return (
              <View
                key={plan.tier}
                style={[
                  styles.planCard,
                  isPremiumFit && styles.planCardPremium,
                  isCurrentPlan && styles.planCardCurrent,
                ]}
              >
                {isPremiumFit && (
                  <View style={styles.premiumBadge}>
                    <Text style={styles.premiumBadgeText}>⭐ MAIS COMPLETO</Text>
                  </View>
                )}

                <View style={styles.planHeader}>
                  <Text style={[styles.planName, isPremiumFit && styles.planNamePremium]}>
                    {plan.tier === 'premium_fit' ? 'DAI + COMPLETO' : (plan.tier === 'premium' ? 'DAI + RECEITAS' : plan.nome)}
                  </Text>
                  <Text style={styles.planDesc}>{plan.descricao}</Text>
                </View>

                {/* Benefícios */}
                <View style={styles.beneficiosContainer}>
                  {plan.tier === 'premium' ? (
                    <DaiReceitasBenefits />
                  ) : plan.tier === 'premium_fit' ? (
                    <>
                      <DaiReceitasBenefits />
                      <View style={styles.benefitsDivider} />
                      <DaiTreinosBenefits />
                    </>
                  ) : (
                    plan.beneficios.map((beneficio, index) => (
                      <View key={index} style={styles.beneficioItem}>
                        <View style={styles.checkIconContainer}>
                          <Text style={styles.checkIcon}>✓</Text>
                        </View>
                        <Text style={styles.beneficioText}>{beneficio}</Text>
                      </View>
                    ))
                  )}
                </View>

                {/* Períodos */}
                <View style={styles.periodosContainer}>
                  <Text style={styles.periodosTitle}>Escolha o período:</Text>
                  {plan.periodos.map((periodo) => {
                    const isSelected = selectedPlan === plan.tier && selectedPeriod === periodo.periodo;
                    const productId = `${plan.tier}_${periodo.periodo}`;
                    const choices = paymentChoices(storePackages, productId, periodo.meses, Platform.OS);
                    const upfront = choices.find(c => c.mode === 'upfront');
                    const baseMonthly = paymentChoices(storePackages, `${plan.tier}_monthly`, 1, Platform.OS)[0];
                    const discountPercent = upfront && baseMonthly && upfront.currency === baseMonthly.currency
                      ? Math.max(0, Math.round((1 - upfront.total / (baseMonthly.price * periodo.meses)) * 100))
                      : Platform.OS === 'web' ? periodo.descontoPercentual : 0;
                    const hasDiscount = discountPercent > 0;
                    const savings = upfront && baseMonthly
                      ? baseMonthly.price * periodo.meses - upfront.total
                      : (plan.periodos.find(p => p.meses === 1)?.precoMensal || 0) * periodo.meses - periodo.precoTotal;

                    return (
                      <View key={periodo.periodo}>
                      <TouchableOpacity
                        style={[
                          styles.periodoCard,
                          isSelected && styles.periodoCardSelected,
                        ]}
                        onPress={() => {
                          setSelectedPlan(plan.tier);
                          setSelectedPeriod(periodo.periodo);
                          setPaymentMode(choices[0]?.mode || 'upfront');
                        }}
                      >
                        <View style={styles.periodoHeader}>
                          <View style={styles.periodoInfo}>
                            <Text style={styles.periodoName}>{periodo.periodoDisplay}</Text>
                            {hasDiscount && (
                              <View style={styles.discountBadge}>
                                <Text style={styles.discountText}>
                                  {discountPercent}% OFF
                                </Text>
                              </View>
                            )}
                          </View>
                          {isSelected && (
                            <View style={styles.selectedIndicator}>
                              <Text style={styles.selectedText}>✓</Text>
                            </View>
                          )}
                        </View>
                        <View style={styles.periodoPriceContainer}>
                          <View>
                            <Text style={styles.periodoTotalPrice}>
                              {upfront?.totalString || (Platform.OS === 'web' ? formatPrice(periodo.precoTotal) : choices.length ? 'Pagamento parcelado disponível' : 'Indisponível na loja')}
                            </Text>
                            <Text style={styles.periodoTotalLabel}>
                              {upfront || Platform.OS === 'web'
                                ? (periodo.meses === 1 ? 'Cobrado a cada mês' : `À vista · cobrado a cada ${periodo.meses} meses`)
                                : choices.length ? 'Selecione para ver as parcelas e o total' : 'Tente novamente mais tarde'}
                            </Text>
                          </View>

                        </View>
                        {hasDiscount && savings > 0 && (
                          <Text style={styles.economiaText}>
                            Economize {upfront
                              ? formatStorePrice(savings, upfront.currency)
                              : formatPrice(savings)}
                          </Text>
                        )}
                      </TouchableOpacity>
                      {isSelected && choices.length > 0 && (
                        <View style={styles.paymentOptions}>
                          <Text style={styles.periodosTitle}>Forma de pagamento</Text>
                          {choices.map(choice => (
                            <TouchableOpacity key={choice.mode}
                              accessibilityRole="radio" accessibilityState={{ checked: paymentMode === choice.mode }}
                              accessibilityLabel={choice.mode === 'upfront' ? 'Pagamento à vista' : 'Pagamento parcelado'}
                              style={[styles.paymentOption, paymentMode === choice.mode && styles.paymentOptionSelected]}
                              onPress={() => setPaymentMode(choice.mode)}>
                              <Text style={styles.paymentTitle}>
                                {choice.mode === 'upfront'
                                  ? (periodo.meses === 1 ? 'Mensal' : 'À vista')
                                  : `${choice.payments} pagamentos mensais`}
                              </Text>
                              <Text style={styles.paymentPrice}>
                                {choice.mode === 'upfront' ? choice.totalString : `${choice.payments} × ${choice.priceString}`}
                              </Text>
                              {choice.mode === 'installments' && <Text style={styles.paymentTerms}>Total do compromisso: {choice.totalString}</Text>}
                              <Text style={styles.paymentTerms}>{renewalText(choice, periodo.meses)}</Text>
                              {choice.mode === 'installments' && <Text style={styles.paymentTerms}>Cancelar a renovação não elimina os pagamentos restantes do compromisso vigente.</Text>}
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                      </View>
                    );
                  })}
                </View>

                {/* Botão de assinar */}
                <TouchableOpacity
                  style={[
                    styles.subscribeButtonContainer,
                    isCurrentPlan && styles.subscribeButtonCurrent,
                    (!selectedPlan || selectedPlan !== plan.tier || !selectedPeriod) && styles.subscribeButtonDisabled,
                    (loading || (Platform.OS !== 'web' && !selectedChoice)) && styles.subscribeButtonDisabled,
                  ]}
                  onPress={() => {
                    if (selectedPlan === plan.tier && selectedPeriod) {
                      handlePurchase(plan.tier, selectedPeriod);
                    } else {
                      Alert.alert('Atenção', 'Selecione um período antes de assinar.');
                    }
                  }}
                  disabled={loading || isCurrentPlan || !selectedPlan || selectedPlan !== plan.tier || !selectedPeriod || (Platform.OS !== 'web' && !selectedChoice)}
                >
                  {isCurrentPlan ? (
                    <View style={[styles.subscribeButton, styles.subscribeButtonCurrent]}>
                      <Text style={[styles.subscribeButtonText, styles.subscribeButtonCurrentText]}>Plano ativo</Text>
                    </View>
                  ) : (
                    <LinearGradient
                      colors={['#FFD26F', '#E7B84F']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.subscribeButton}
                    >
                      {loading ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text style={styles.subscribeButtonText}>{selectedChoice ? (paymentMode === 'installments' ? `Assinar em ${selectedChoice.payments} pagamentos` : 'Assinar agora') : Platform.OS === 'web' ? 'Visualização dos planos' : 'Selecione uma opção disponível'}</Text>
                      )}
                    </LinearGradient>
                  )}
                </TouchableOpacity>
              </View>
            );
          })}
        </View>

        {/* Informações adicionais */}
        <View style={styles.footer}>
          <Text style={styles.footerTitle}>Informações da assinatura</Text>
          <View style={styles.footerItem}>
            <View style={styles.footerIcon}>
              <Ionicons name="card-outline" size={15} color="#d5a43d" />
            </View>
            <Text style={styles.footerText}>As assinaturas são renovadas automaticamente. Você pode cancelar a renovação nas configurações da loja. Nos planos parcelados, permanecem os pagamentos do compromisso vigente.</Text>
          </View>
          <View style={styles.footerItem}>
            <View style={styles.footerIcon}>
              <Ionicons name="lock-closed-outline" size={15} color="#d5a43d" />
            </View>
            <Text style={styles.footerText}>Pagamentos processados com segurança pela Apple ou Google.</Text>
          </View>
          <View style={styles.footerItem}>
            <View style={styles.footerIcon}>
              <Ionicons name="pricetag-outline" size={15} color="#d5a43d" />
            </View>
            <Text style={styles.footerText}>Descontos aplicados aos planos trimestrais e anuais.</Text>
          </View>
          <TouchableOpacity accessibilityRole="link" style={styles.managementButton} onPress={() => navigation.navigate('TermsOfService' as never)}>
            <Text style={styles.managementTitle}>Termos de uso</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="link" style={styles.managementButton} onPress={() => navigation.navigate('PrivacyPolicy' as never)}>
            <Text style={styles.managementTitle}>Política de privacidade</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.managementSection}>
          {Platform.OS !== 'web' && (
            <>
              <View style={styles.managementCard}>
                <TouchableOpacity accessibilityRole="button" style={styles.managementButton}
                  onPress={handleManageSubscription}>
                  <Ionicons name="settings-outline" size={18} color="#d5a43d" />
                  <Text style={styles.managementTitle}>Gerenciar ou cancelar assinatura</Text>
                  <Ionicons name="chevron-forward" size={16} color="#d5a43d" />
                </TouchableOpacity>
                <Text style={styles.managementDescription}>
                  Abre a loja para alterar o plano ou cancelar a renovação. O acesso normalmente continua até o fim do período. Não solicita reembolso.
                </Text>
              </View>
              {Platform.OS === 'ios' && (
                <View style={styles.managementCard}>
                  <TouchableOpacity accessibilityRole="link" style={styles.managementButton}
                    onPress={() => openStorePage('https://reportaproblem.apple.com/')}>
                    <Ionicons name="receipt-outline" size={18} color="#d5a43d" />
                    <Text style={styles.managementTitle}>Solicitar reembolso à Apple</Text>
                    <Ionicons name="chevron-forward" size={16} color="#d5a43d" />
                  </TouchableOpacity>
                  <Text style={styles.managementDescription}>
                    Escolha a compra e solicite a devolução no site da Apple. A aprovação depende da análise da Apple.
                  </Text>
                </View>
              )}
            </>
          )}
          <View style={styles.managementCard}>
            <TouchableOpacity accessibilityRole="button" style={styles.managementButton}
              onPress={handleRestore} disabled={loading}>
              <Ionicons name="refresh-outline" size={18} color="#d5a43d" />
              <Text style={styles.managementTitle}>Restaurar compras</Text>
            </TouchableOpacity>
            <Text style={styles.managementDescription}>
              Já assinou, mas seu acesso não aparece? Recupere uma compra existente. Isso não cancela nem reativa a renovação.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  paymentOptions: { marginBottom: 16, gap: 10 },
  paymentOption: { padding: 16, borderRadius: 14, borderWidth: 1, borderColor: '#555', backgroundColor: '#202020' },
  paymentOptionSelected: { borderColor: '#FFD26F', backgroundColor: '#302919' },
  paymentTitle: { color: '#fff', fontSize: 14, fontFamily: fonts.body },
  paymentPrice: { color: '#FFD26F', fontSize: 20, marginVertical: 8, fontFamily: fonts.body },
  paymentTerms: { color: '#ddd', fontSize: 12, lineHeight: 18, marginTop: 4, fontFamily: fonts.body },
  container: {
    flex: 1,
    backgroundColor: '#0a0a0a',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#999',
    marginTop: 16,
    fontSize: 14,
    fontWeight: '400',
    letterSpacing: 0.5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 20,
    backgroundColor: 'transparent',
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: fonts.bodyMedium,
    color: '#fff',
    letterSpacing: 0.1,
  },
  headerSpacer: {
    width: 40,
    height: 40,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 36,
  },
  currentPlanCard: {
    backgroundColor: 'rgba(200, 146, 26, 0.08)',
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(200, 146, 26, 0.3)',
  },
  currentPlanHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  currentPlanTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.8)',
    letterSpacing: 0.5,
  },
  badge: {
    backgroundColor: 'rgba(200, 146, 26, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(200, 146, 26, 0.5)',
  },
  badgeText: {
    color: '#e5a93d',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  currentPlanDesc: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
    lineHeight: 20,
  },
  currentPlanExpiry: {
    fontSize: 13,
    color: '#c8921a',
    fontWeight: '500',
  },
  infoCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  infoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 7,
  },
  infoIcon: {
    width: 27,
    height: 27,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
    backgroundColor: 'rgba(200,146,26,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(200,146,26,0.18)',
  },
  infoTitle: {
    fontSize: 14,
    fontFamily: fonts.bodyMedium,
    color: 'rgba(255,255,255,0.92)',
    letterSpacing: 0.1,
  },
  infoText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.68)',
    lineHeight: 18,
    fontFamily: fonts.body,
    paddingLeft: 36,
  },
  plansContainer: {
    gap: 18,
    marginBottom: 14,
  },
  planCard: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  planCardPremium: {
    borderColor: 'rgba(200, 146, 26, 0.4)',
    backgroundColor: 'rgba(200, 146, 26, 0.04)',
    shadowColor: '#c8921a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  planCardCurrent: {
    borderColor: 'rgba(200, 146, 26, 0.4)',
  },
  premiumBadge: {
    position: 'absolute',
    top: -14,
    alignSelf: 'center',
    backgroundColor: '#c8921a',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: '#c8921a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 2,
  },
  premiumBadgeText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: fonts.bodySemiBold,
    letterSpacing: 1,
  },
  planHeader: {
    marginBottom: 16,
    paddingTop: 8,
    alignItems: 'center',
  },
  planName: {
    fontSize: 24,
    fontFamily: fonts.title,
    color: '#fff',
    marginBottom: 8,
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  planNamePremium: {
    color: '#e5a93d',
  },
  planDesc: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.64)',
    lineHeight: 17,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  beneficiosContainer: {
    marginBottom: 16,
    gap: 10,
  },
  beneficioItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkIconContainer: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(200, 146, 26, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkIcon: {
    color: '#c8921a',
    fontSize: 12,
    fontWeight: '900',
  },
  beneficioText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 20,
    flex: 1,
    fontWeight: '400',
  },
  periodosContainer: {
    marginBottom: 14,
    gap: 8,
  },
  periodosTitle: {
    fontSize: 13,
    fontFamily: fonts.bodyMedium,
    color: '#E7C48A',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  periodoCard: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  periodoCardSelected: {
    borderColor: 'rgba(200, 146, 26, 0.5)',
    backgroundColor: 'rgba(200, 146, 26, 0.08)',
  },
  periodoHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  periodoInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  periodoName: {
    fontSize: 16,
    fontFamily: fonts.bodyMedium,
    color: '#fff',
    letterSpacing: 0.3,
  },
  discountBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  discountText: {
    color: '#34d399',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  selectedIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#c8921a',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#c8921a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
  },
  selectedText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  periodoPriceContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 6,
  },
  periodoTotalPrice: {
    fontSize: 30,
    fontFamily: fonts.bodySemiBold,
    color: '#fff',
  },
  periodoTotalLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
  },
  periodoMonthlyContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  periodoMonthlyPrice: {
    fontSize: 22,
    fontFamily: fonts.bodySemiBold,
    color: '#e5a93d',
  },
  periodoMonthlyLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.5)',
    marginLeft: 4,
  },
  economiaText: {
    fontSize: 12,
    color: '#34d399',
    fontWeight: '500',
    marginTop: 6,
  },
  subscribeButtonContainer: {
    borderRadius: 28,
    overflow: 'hidden',
    marginTop: 16,
    width: '100%',
    shadowColor: '#c8921a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  subscribeButton: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subscribeButtonPremium: {
    backgroundColor: '#c8921a',
  },
  subscribeButtonCurrent: {
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  subscribeButtonCurrentText: {
    color: 'rgba(255,255,255,0.74)',
  },
  subscribeButtonDisabled: {
    opacity: 0.6,
  },
  subscribeButtonText: {
    color: '#17130c',
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
    letterSpacing: 0.1,
  },
  managementSection: { marginTop: 12, gap: 8 },
  managementCard: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  managementButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  managementTitle: { flex: 1, color: '#d5a43d', fontSize: 13, fontFamily: fonts.bodyMedium },
  managementDescription: { color: 'rgba(255,255,255,0.65)', fontSize: 12, lineHeight: 17, marginTop: 2 },
  footer: {
    marginTop: 4,
    padding: 16,
    backgroundColor: 'rgba(255,255,255,0.035)',
    borderRadius: 18,
    gap: 13,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  footerTitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 12,
    fontFamily: fonts.bodyMedium,
    marginBottom: 2,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  footerIcon: {
    width: 27,
    height: 27,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    backgroundColor: 'rgba(200,146,26,0.09)',
  },
  footerText: {
    flex: 1,
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 17,
    fontFamily: fonts.body,
  },
  daiReceitasContainer: {
    gap: 8,
    paddingVertical: 4,
  },
  daiReceitasTitle: {
    fontSize: 13,
    fontFamily: fonts.bodySemiBold,
    color: '#e5a93d',
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  daiItem: {
    gap: 2,
  },
  daiItemHeader: {
    fontSize: 12,
    fontFamily: fonts.bodyMedium,
    color: 'rgba(255,255,255,0.9)',
  },
  daiItemSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    lineHeight: 18,
    paddingLeft: 4,
  },
  benefitsDivider: {
    height: 1,
    backgroundColor: 'rgba(200,146,26,0.28)',
    marginVertical: 12,
  },
  daiTreinosContainer: {
    gap: 10,
  },
  daiTreinosTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontFamily: fonts.title,
    color: '#e5a93d',
  },
  specialistText: {
    fontSize: 11,
    lineHeight: 16,
    color: '#ffffff',
    fontWeight: '600',
    marginTop: -8,
  },
  trainingIntro: {
    fontSize: 11,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.68)',
  },
  trainingClosing: {
    marginTop: 4,
    padding: 14,
    borderRadius: 14,
    backgroundColor: 'rgba(200,146,26,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(200,146,26,0.2)',
    gap: 7,
  },
  trainingClosingText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    lineHeight: 17,
  },
  trainingFormula: {
    color: '#e5a93d',
    fontSize: 11,
    lineHeight: 17,
    fontWeight: '700',
  },
});
