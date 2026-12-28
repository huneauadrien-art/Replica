// Recherche dans le catalogue officiel E-Phy, puis choix de l'usage qui remplit la fiche produit.

import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  chercherEphy,
  doseParHa,
  estBiocontrole,
  ficheDepuisEphy,
  FILTRES_CULTURE,
  libelleUsage,
  nomTrouve,
  produitUtilisable,
  usagesPour,
  type FicheEphy,
  type FiltreCulture,
  type ProduitEphy,
  type UsageEphy,
} from '../core/ephy';
import { fmt } from '../core/registre';
import { useEphy } from '../data/ephy';
import { aujourdhui } from '../data/store';
import { Badge, Bouton, Carte, Champ, Ligne, ListeAlertes, Puce, SousTitre, Texte } from './kit';

const MAX_RESULTATS = 25;
const jourFr = (iso: string) => iso.split('-').reverse().join('/');

export function RechercheEphy({ depart = '', onChoisir }: { depart?: string; onChoisir: (f: FicheEphy, usage?: UsageEphy) => void }) {
  const { catalogue, chargement, message } = useEphy();
  const [texte, setTexte] = useState(depart);
  const [filtre, setFiltre] = useState<FiltreCulture>('Vigne');
  const [choisi, setChoisi] = useState<ProduitEphy | null>(null);
  const jour = aujourdhui();
  const resultats = useMemo(() => (catalogue ? chercherEphy(catalogue, texte, filtre, jour) : []), [catalogue, texte, filtre, jour]);

  if (!catalogue)
    return chargement ? <Texte doux>Chargement du catalogue…</Texte> : <ListeAlertes alertes={[{ niveau: 'attention', message: message ?? 'Catalogue indisponible.' }]} />;

  const filtres = (
    <Ligne>
      {FILTRES_CULTURE.map((f) => (
        <Puce key={f} titre={f} actif={filtre === f} onPress={() => setFiltre(f)} />
      ))}
    </Ligne>
  );

  return (
    <View style={{ gap: 12 }}>
      {choisi ? (
        <>
          <Bouton titre="‹ Retour aux résultats" variante="secondaire" onPress={() => setChoisi(null)} />
          {filtres}
          <Fiche p={choisi} nom={nomTrouve(choisi, texte)} usages={usagesPour(choisi, filtre, jour)} jour={jour} onChoisir={(u) => onChoisir(ficheDepuisEphy(choisi, u, texte), u)} />
        </>
      ) : (
        <>
          <Champ label="Nom, n° AMM ou substance active" value={texte} onChangeText={setTexte} autoCorrect={false} placeholder="bouillie bordelaise, soufre…" />
          {filtres}
          {texte.trim().length >= 2 && resultats.length === 0 && (
            <Texte doux>Aucun produit professionnel trouvé. Essayez avec moins de mots, ou « Toutes » les cultures.</Texte>
          )}
          {resultats.slice(0, MAX_RESULTATS).map((p) => (
            <Carte key={p.amm} onPress={() => setChoisi(p)}>
              <Texte gras>{nomTrouve(p, texte)}</Texte>
              <Texte doux>{[`AMM ${p.amm}`, nomTrouve(p, texte) !== p.nom && `autre nom de ${p.nom}`, p.fonctions?.join(', ')].filter(Boolean).join(' · ')}</Texte>
              <Etiquettes p={p} jour={jour} />
            </Carte>
          ))}
          {resultats.length > MAX_RESULTATS && <Texte doux>{`${resultats.length - MAX_RESULTATS} autres produits : précisez la recherche.`}</Texte>}
        </>
      )}
      <Texte doux>{`Données E-Phy - Anses, mises à jour le ${jourFr(catalogue.date)}. L'étiquette du produit fait foi.`}</Texte>
    </View>
  );
}

function Etiquettes({ p, jour }: { p: ProduitEphy; jour: string }) {
  const bio = p.mentions?.some((m) => /agriculture biologique/i.test(m));
  if (!p.retire && !estBiocontrole(p) && !bio) return null;
  return (
    <Ligne>
      {p.retire && (
        <Badge texte={`${produitUtilisable(p, jour) ? 'Retrait en cours' : 'Retiré'}${p.retire !== '?' ? ` (${jourFr(p.retire)})` : ''}`} ton="danger" />
      )}
      {estBiocontrole(p) && <Badge texte="Biocontrôle" ton="ok" />}
      {bio && <Badge texte="Utilisable en bio" ton="ok" />}
    </Ligne>
  );
}

function Fiche({ p, nom, usages, jour, onChoisir }: { p: ProduitEphy; nom: string; usages: UsageEphy[]; jour: string; onChoisir: (u?: UsageEphy) => void }) {
  return (
    <>
      <Carte>
        <Texte gras>{nom}</Texte>
        <Texte doux>{[`AMM ${p.amm}`, nom !== p.nom && `autre nom de ${p.nom}`, p.titulaire].filter(Boolean).join(' · ')}</Texte>
        {p.substances && <Texte doux>{p.substances.join(' + ')}</Texte>}
        {p.rentree && <Texte>{`Délai de rentrée : ${p.rentree}`}</Texte>}
        <Etiquettes p={p} jour={jour} />
      </Carte>
      {!produitUtilisable(p, jour) && <ListeAlertes alertes={[{ niveau: 'danger', message: "Ce produit est retiré : il n'est plus autorisé." }]} />}
      {usages.length > 0 ? (
        <>
          <SousTitre>Choisissez votre usage</SousTitre>
          <Texte doux>La dose, le délai avant récolte et la ZNT de cet usage rempliront la fiche.</Texte>
        </>
      ) : (
        <Texte doux>Aucun usage en cours pour ce choix de culture dans le catalogue.</Texte>
      )}
      {usages.map((u, i) => (
        <Usage key={i} u={u} onPress={() => onChoisir(u)} />
      ))}
      <Bouton titre="Reprendre sans usage (nom et AMM)" variante="secondaire" onPress={() => onChoisir()} />
    </>
  );
}

function Usage({ u, onPress }: { u: UsageEphy; onPress: () => void }) {
  const ha = doseParHa(u);
  const dose = u.dose == null ? 'dose non indiquée' : `${fmt(u.dose, 4)} ${u.uniteDose ?? ''}`;
  const details = [
    u.dar != null && `DAR ${u.dar} j`,
    u.nbMax != null && `${u.nbMax} application(s) max`,
    u.znt != null && `ZNT eau ${u.znt} m`,
    u.zntArthropodes != null && `ZNT insectes ${u.zntArthropodes} m`,
    u.zntPlantes != null && `ZNT plantes ${u.zntPlantes} m`,
    (u.bbchMin || u.bbchMax) && `stades BBCH ${u.bbchMin ?? '…'} à ${u.bbchMax ?? '…'}`,
  ].filter(Boolean);
  return (
    <Carte onPress={onPress}>
      <Texte gras>{libelleUsage(u)}</Texte>
      <Texte>{ha && !/^(L|kg)\/ha$/.test(u.uniteDose ?? '') ? `${dose}, soit ${fmt(ha.dose, 4)} ${ha.unite}/ha` : dose}</Texte>
      {details.length > 0 && <Texte doux>{details.join(' · ')}</Texte>}
      {u.condition && <Texte doux>{u.condition}</Texte>}
      {u.fin && <Badge texte={`Utilisable jusqu'au ${jourFr(u.fin)}`} ton="attention" />}
    </Carte>
  );
}
