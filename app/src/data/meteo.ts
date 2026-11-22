// Météo de la station, lue sur le NAS ; la dernière réponse est gardée pour l'afficher hors réseau.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import type { Meteo } from '../core/meteo';
import { appelServeur } from './serveur';
import { useStore } from './store';

const CLE = 'registre-vigne/meteo';
// Boîtier en direct sur le NAS : relevé chaque minute ; sinon internet, tous les quarts d'heure.
const RAFRAICHIR_MS = 5 * 60 * 1000;
const RAFRAICHIR_DIRECT_MS = 60 * 1000;

export function useMeteo(): { meteo: Meteo | null; actualiser: () => Promise<void>; horsLigne: boolean } {
  const { synchro } = useStore();
  const [meteo, setMeteo] = useState<Meteo | null>(null);
  const [horsLigne, setHorsLigne] = useState(false);
  const direct = meteo?.actuel?.source === 'local';

  const actualiser = useCallback(async () => {
    if (!synchro.serveur) return;
    try {
      const m = await appelServeur<Meteo>(synchro.serveur, '/api/meteo');
      setMeteo(m);
      setHorsLigne(false);
      AsyncStorage.setItem(CLE, JSON.stringify(m)).catch(() => {});
    } catch {
      // NAS injoignable (dans les vignes) ou ancienne version du NAS : on garde la dernière météo connue.
      setHorsLigne(true);
    }
  }, [synchro.serveur]);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((t) => t && setMeteo((m) => m ?? (JSON.parse(t) as Meteo)))
      .catch(() => {});
    void actualiser();
    const i = setInterval(() => void actualiser(), direct ? RAFRAICHIR_DIRECT_MS : RAFRAICHIR_MS);
    return () => clearInterval(i);
  }, [actualiser, direct]);

  return { meteo, actualiser, horsLigne };
}
