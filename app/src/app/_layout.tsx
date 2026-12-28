import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StoreProvider } from '../data/store';
import { couleurs } from '../ui/kit';

export default function Racine() {
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: couleurs.vigne,
          headerStyle: { backgroundColor: couleurs.fond },
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: couleurs.fond },
          headerBackTitle: 'Retour',
        }}
      >
        <Stack.Screen name="(onglets)" options={{ headerShown: false }} />
        <Stack.Screen name="import" options={{ title: 'Importer le fichier PAC' }} />
        <Stack.Screen name="parcelle/[id]" options={{ title: 'Parcelle' }} />
        <Stack.Screen name="produit/[id]" options={{ title: 'Produit' }} />
        <Stack.Screen name="traitement/[id]" options={{ title: 'Traitement' }} />
        <Stack.Screen name="ephy" options={{ title: 'Produits autorisés (E-Phy)' }} />
        <Stack.Screen name="ift" options={{ title: 'IFT de la campagne' }} />
        <Stack.Screen name="carburant/index" options={{ title: 'Carburant' }} />
        <Stack.Screen name="carburant/[id]" options={{ title: 'Carburant' }} />
        <Stack.Screen name="cuve/[id]" options={{ title: 'Cuve' }} />
        <Stack.Screen name="materiel/index" options={{ title: 'Matériel' }} />
        <Stack.Screen name="materiel/[id]" options={{ title: 'Matériel' }} />
        <Stack.Screen name="entretien/[id]" options={{ title: 'Entretien' }} />
        <Stack.Screen name="reglages" options={{ title: 'Serveur NAS' }} />
        <Stack.Screen name="factures/index" options={{ title: "Factures d'achat" }} />
        <Stack.Screen name="factures/[id]" options={{ title: 'Facture' }} />
        <Stack.Screen name="factures/couts" options={{ title: 'Coûts par parcelle' }} />
        <Stack.Screen name="factures/export" options={{ title: 'Export comptable' }} />
      </Stack>
    </StoreProvider>
  );
}
