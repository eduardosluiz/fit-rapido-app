import AppBackground from '../components/AppBackground';
import type { NavigationState } from '@react-navigation/native';
import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, CommonActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications } from '../hooks/useNotifications';
import colors from '../constants/colors';

// Auth Screens
import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';

// Main Screens
import ReceitasScreen from '../screens/receitas/ReceitasScreen';
import ReceitaDetailScreen from '../screens/receitas/ReceitaDetailScreen';
import GlossarioScreen from '../screens/receitas/GlossarioScreen';
import TreinosScreen from '../screens/treinos/TreinosScreen';
import TreinoDetailScreen from '../screens/treinos/TreinoDetailScreen';
import ExerciseDetailScreen from '../screens/treinos/ExerciseDetailScreen';
import WorkoutCompleteScreen from '../screens/treinos/WorkoutCompleteScreen';
import ModalityWorkoutsScreen from '../screens/treinos/ModalityWorkoutsScreen';
import ModalityDayWorkoutScreen from '../screens/treinos/ModalityDayWorkoutScreen';
import BibliotecaTreinosScreen from '../screens/treinos/BibliotecaTreinosScreen';
import FavoritosScreen from '../screens/favoritos/FavoritosScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import SubscriptionsScreen from '../screens/subscriptions/SubscriptionsScreen';
import PrivacyPolicyScreen from '../screens/legal/PrivacyPolicyScreen';
import TermsOfServiceScreen from '../screens/legal/TermsOfServiceScreen';
import NotificationSettingsScreen from '../screens/settings/NotificationSettingsScreen';
import FeedScreen from '../screens/feed/FeedScreen';
import SumarioReceitasScreen from '../screens/receitas/SumarioReceitasScreen';

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  PrivacyPolicy: undefined;
  TermsOfService: undefined;
};

export type MainTabParamList = {
  Feed: undefined;
  Receitas: undefined;
  Treinos: undefined;
  Favoritos: undefined;
  Profile: undefined;
};

export type MainStackParamList = {
  Tabs: undefined;
  Feed: undefined;
  ReceitaDetail: { receitaId: string };
  TreinoDetail: { treinoId: string };
  ExerciseDetail: { treinoId: string; exerciseIndex?: number; exerciseIds?: string[] };
  WorkoutComplete: { exerciseCount: number };
  Subscriptions: { recommendedTier?: 'premium' | 'premium_fit' } | undefined;
  PrivacyPolicy: undefined;
  TermsOfService: undefined;
  NotificationSettings: undefined;
  SumarioReceitas: undefined;
};

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const MainTabs = createBottomTabNavigator<MainTabParamList>();
const MainStack = createNativeStackNavigator<MainStackParamList>();

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
      <AuthStack.Screen
        name="PrivacyPolicy"
        component={PrivacyPolicyScreen}
        options={{ headerShown: false }}
      />
      <AuthStack.Screen
        name="TermsOfService"
        component={TermsOfServiceScreen}
        options={{ headerShown: false }}
      />
    </AuthStack.Navigator>
  );
}

// Stack Navigator para Receitas (inclui lista e detalhes)
function ReceitasStack() {
  const ReceitasStackNav = createNativeStackNavigator();
  return (
    <ReceitasStackNav.Navigator
      initialRouteName="ReceitasList"
    >
      <ReceitasStackNav.Screen
        name="ReceitasList"
        component={ReceitasScreen}
        options={{ headerShown: false }}
      />
      <ReceitasStackNav.Screen
        name="ReceitasFree"
        component={ReceitasScreen}
        options={{ headerShown: false }}
      />
      <ReceitasStackNav.Screen
        name="ReceitaDetail"
        component={ReceitaDetailScreen}
        options={{
          title: 'Detalhes da Receita',
          headerStyle: { backgroundColor: '#1a1a1a' },
          headerTintColor: '#c8921a',
          headerBackTitleVisible: false,
        }}
      />
      <ReceitasStackNav.Screen
        name="Glossario"
        component={GlossarioScreen}
        options={{ headerShown: false }}
      />
    </ReceitasStackNav.Navigator>
  );
}

// Stack Navigator para Treinos (inclui lista e detalhes)
const TreinosStackNav = createNativeStackNavigator();
function TreinosStack() {
  return (
    <TreinosStackNav.Navigator
      initialRouteName="TreinosList"
    >
      <TreinosStackNav.Screen
        name="TreinosList"
        component={TreinosScreen}
        options={{ headerShown: false }}
      />
      <TreinosStackNav.Screen
        name="TreinoDetail"
        component={TreinoDetailScreen}
        options={{
          title: 'Detalhes do Treino',
          headerStyle: { backgroundColor: '#1a1a1a' },
          headerTintColor: '#c8921a',
        }}
      />
      <TreinosStackNav.Screen
        name="ExerciseDetail"
        component={ExerciseDetailScreen}
        options={{
          headerShown: false,
        }}
      />
      <TreinosStackNav.Screen name="WorkoutComplete" component={WorkoutCompleteScreen} options={{ headerShown: false, gestureEnabled: false }} />
      <TreinosStackNav.Screen
        name="ModalityWorkouts"
        component={ModalityWorkoutsScreen}
        options={{
          headerShown: false,
        }}
      />
      <TreinosStackNav.Screen
        name="ModalityDayWorkout"
        component={ModalityDayWorkoutScreen}
        options={{ headerShown: false }}
      />
      <TreinosStackNav.Screen
        name="BibliotecaTreinos"
        component={BibliotecaTreinosScreen}
        options={{
          headerShown: false,
        }}
      />
    </TreinosStackNav.Navigator>
  );
}

const FeedStackNav = createNativeStackNavigator();
function FeedStack() {
  return (
    <FeedStackNav.Navigator initialRouteName="FeedMain">
      <FeedStackNav.Screen name="FeedMain" component={FeedScreen} options={{ headerShown: false }} />
      <FeedStackNav.Screen name="SumarioReceitas" component={SumarioReceitasScreen} options={{ headerShown: false }} />
    </FeedStackNav.Navigator>
  );
}

function TabsNavigator() {

  return (
    <MainTabs.Navigator
      initialRouteName="Feed"
      screenListeners={({ navigation, route }) => ({
        tabPress: event => {
          event.preventDefault();
          const state = navigation.getState() as NavigationState;
          const roots: Record<string, string> = { Feed: 'FeedMain', Receitas: 'ReceitasList', Treinos: 'TreinosList' };
          const root = roots[route.name];
          navigation.dispatch({
            ...CommonActions.reset({
              ...state,
              index: state.routes.findIndex(item => item.key === route.key),
              routes: state.routes.map(item => item.key !== route.key ? item : {
                ...item,
                params: undefined,
                ...(root ? { state: { index: 0, routes: [{ ...(item.state?.routes.find(child => child.name === root) || { name: root }), params: { resetFiltersKey: Date.now() } }] } } : {}),
              }),
            }),
            target: state.key,
          });
        },
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: '#666',
        tabBarStyle: {
          backgroundColor: '#1a1a1a',
          borderTopColor: '#333',
        },
      }}
    >
      <MainTabs.Screen
        name="Feed"
        component={FeedStack}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color} />
          ),
          tabBarLabel: 'Feed',
        }}
      />
      <MainTabs.Screen
        name="Receitas"
        component={ReceitasStack}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="restaurant" size={size} color={color} />
          ),
        }}
      />
      <MainTabs.Screen
        name="Treinos"
        component={TreinosStack}
        options={{
          tabBarIcon: ({ color, size }) => (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="fitness" size={size} color={color} />
            </View>
          ),
        }}
      />
      <MainTabs.Screen
        name="Favoritos"
        component={FavoritosScreen}
        options={{
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="heart" size={size} color={color} />
          ),
        }}
      />
      <MainTabs.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: 'Perfil',
          tabBarLabel: 'Perfil',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person" size={size} color={color} />
          ),
        }}
      />
    </MainTabs.Navigator>
  );
}

function MainNavigator() {
  return (
    <MainStack.Navigator>
      <MainStack.Screen name="Tabs" component={TabsNavigator} options={{ headerShown: false }} />
      <MainStack.Screen
        name="Subscriptions"
        component={SubscriptionsScreen}
        options={{
          headerShown: false,
        }}
      />
      <MainStack.Screen
        name="PrivacyPolicy"
        component={PrivacyPolicyScreen}
        options={{ headerShown: false }}
      />
      <MainStack.Screen
        name="TermsOfService"
        component={TermsOfServiceScreen}
        options={{ headerShown: false }}
      />
      <MainStack.Screen
        name="NotificationSettings"
        component={NotificationSettingsScreen}
        options={{
          headerShown: false,
        }}
      />
    </MainStack.Navigator>
  );
}

// Componente wrapper para inicializar notificações
function NavigationWithNotifications() {
  const { isAuthenticated } = useAuth();
  
  // Sempre chamar o hook, mas só registrar se autenticado
  useNotifications();

  return null;
}

export default function Navigation() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <AppBackground><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#c8921a" />
      </View></AppBackground>
    );
  }

  return (
    <NavigationContainer>
      {isAuthenticated && <NavigationWithNotifications />}
      {isAuthenticated ? <MainNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
