// Niveau d'une cuve, en barre.

import { View } from 'react-native';
import { cuveBasse, niveauCuve } from '../core/carburant';
import { fmt } from '../core/registre';
import type { Cuve } from '../core/types';
import { useStore } from '../data/store';
import { Badge, couleurs, Ligne, Texte } from './kit';

export function Jauge({ cuve }: { cuve: Cuve }) {
  const { donnees: d } = useStore();
  const niveau = niveauCuve(d, cuve.id);
  const bas = cuveBasse(d, cuve);
  const part = cuve.capaciteL ? Math.max(0, Math.min(1, niveau / cuve.capaciteL)) : undefined;
  return (
    <View style={{ gap: 6 }}>
      <Ligne>
        <View style={{ flex: 1 }}>
          <Texte gras>{cuve.nom}</Texte>
        </View>
        {niveau < 0 ? <Badge texte="À vérifier : faites une jauge" ton="danger" /> : bas ? <Badge texte="Cuve basse" ton="attention" /> : null}
      </Ligne>
      {part != null && (
        <View style={{ height: 14, borderRadius: 7, backgroundColor: couleurs.bord, overflow: 'hidden' }}>
          <View style={{ height: 14, width: `${part * 100}%`, backgroundColor: niveau < 0 || bas ? couleurs.danger : couleurs.feuille }} />
        </View>
      )}
      <Texte>
        {fmt(niveau, 0)} L{cuve.capaciteL ? ` sur ${fmt(cuve.capaciteL, 0)} L` : ''}
      </Texte>
    </View>
  );
}
