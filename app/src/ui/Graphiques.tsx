// Petits graphiques météo en SVG : courbes sur les dernières heures, barres par jour.
// Un appui sur le graphique affiche la valeur à cet endroit (l'équivalent du survol à la souris).

import { useState } from 'react';
import { type GestureResponderEvent, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fmt } from '../core/registre';
import { couleurs } from './kit';

/** Palette des séries (ordre fixe) : bleu, puis orange. Vérifiée pour les daltonismes. */
export const SERIES = ['#2a78d6', '#eb6834'];
const GRILLE = '#E4E1D8';
const ENCRE = couleurs.texte;
const ENCRE_DOUCE = couleurs.doux;

export type Point = { t: number; v: number };
export type Serie = { nom: string; points: Point[] };

const heure = (t: number) => new Date(t * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const jourHeure = (t: number) =>
  new Date(t * 1000).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/** Bornes « rondes » de l'axe vertical. */
function bornes(min: number, max: number, zero: boolean): [number, number, number] {
  if (zero) min = Math.min(0, min);
  if (max - min < 1e-9) {
    max += 1;
    min -= zero ? 0 : 1;
  }
  const brut = (max - min) / 3;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= brut) ?? brut;
  return [Math.floor(min / pas) * pas, Math.ceil(max / pas) * pas, pas];
}

export function Courbes({ series, unite, decimales = 0, zero = false, hauteur = 170 }: { series: Serie[]; unite: string; decimales?: number; zero?: boolean; hauteur?: number }) {
  const [largeur, setLargeur] = useState(0);
  const [touche, setTouche] = useState<number | null>(null);
  const tous = series.flatMap((s) => s.points);
  if (tous.length < 2) return <Text style={{ color: ENCRE_DOUCE }}>Pas encore assez de relevés pour une courbe.</Text>;

  const gauche = 36;
  const droite = 8;
  const haut = 10;
  const bas = 22;
  const t0 = Math.min(...tous.map((p) => p.t));
  const t1 = Math.max(...tous.map((p) => p.t));
  const [y0, y1, pas] = bornes(Math.min(...tous.map((p) => p.v)), Math.max(...tous.map((p) => p.v)), zero);
  const w = Math.max(largeur - gauche - droite, 10);
  const h = hauteur - haut - bas;
  const x = (t: number) => gauche + ((t - t0) / Math.max(t1 - t0, 1)) * w;
  const y = (v: number) => haut + (1 - (v - y0) / (y1 - y0)) * h;
  const graduations: number[] = [];
  for (let v = y0; v <= y1 + pas / 2; v += pas) graduations.push(v);

  // Un trou de plus de 30 min entre deux relevés coupe la courbe (le NAS était éteint…).
  const chemin = (pts: Point[]) =>
    pts.map((p, i) => `${i === 0 || p.t - pts[i - 1].t > 1800 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');

  const tSel = touche == null ? null : t0 + ((touche - gauche) / w) * (t1 - t0);
  const proches = tSel == null ? [] : series.map((s) => s.points.reduce((m, p) => (Math.abs(p.t - tSel) < Math.abs(m.t - tSel) ? p : m), s.points[0]));

  const toucher = (e: GestureResponderEvent) => setTouche(Math.min(Math.max(e.nativeEvent.locationX, gauche), gauche + w));

  return (
    <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
      {series.length > 1 && (
        <View style={{ flexDirection: 'row', gap: 14, marginBottom: 6, flexWrap: 'wrap' }}>
          {series.map((s, i) => (
            <View key={s.nom} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: SERIES[i] }} />
              <Text style={{ color: ENCRE, fontSize: 13 }}>{s.nom}</Text>
            </View>
          ))}
        </View>
      )}
      <View
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => true}
        onResponderGrant={toucher}
        onResponderMove={toucher}
        accessibilityLabel={`Graphique ${series.map((s) => s.nom).join(', ')}`}
      >
        {largeur > 0 && (
          <Svg width={largeur} height={hauteur} pointerEvents="none">
            {graduations.map((v) => (
              <Line key={v} x1={gauche} x2={gauche + w} y1={y(v)} y2={y(v)} stroke={GRILLE} strokeWidth={1} />
            ))}
            {graduations.map((v) => (
              <SvgText key={`l${v}`} x={gauche - 6} y={y(v) + 4} fontSize={11} fill={ENCRE_DOUCE} textAnchor="end">
                {fmt(v, decimales)}
              </SvgText>
            ))}
            {[t0, (t0 + t1) / 2, t1].map((t, i) => (
              <SvgText key={`t${i}`} x={x(t)} y={hauteur - 6} fontSize={11} fill={ENCRE_DOUCE} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
                {t1 - t0 > 20 * 3600 ? jourHeure(t) : heure(t)}
              </SvgText>
            ))}
            {series.map((s, i) => (
              <Path key={s.nom} d={chemin(s.points)} stroke={SERIES[i]} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {touche != null && <Line x1={touche} x2={touche} y1={haut} y2={haut + h} stroke={ENCRE_DOUCE} strokeWidth={1} />}
            {proches.map((p, i) => (
              <Circle key={i} cx={x(p.t)} cy={y(p.v)} r={4} fill={SERIES[i]} stroke="#FFFFFF" strokeWidth={2} />
            ))}
          </Svg>
        )}
      </View>
      <Text style={{ color: ENCRE_DOUCE, fontSize: 13, minHeight: 18 }}>
        {proches.length
          ? `${jourHeure(proches[0].t)} · ${proches.map((p, i) => `${series.length > 1 ? `${series[i].nom} ` : ''}${fmt(p.v, decimales)} ${unite}`).join(' · ')}`
          : 'Touchez la courbe pour lire une valeur.'}
      </Text>
    </View>
  );
}

export function BarresParJour({ jours, unite, hauteur = 150 }: { jours: { jour: string; v: number }[]; unite: string; hauteur?: number }) {
  const [largeur, setLargeur] = useState(0);
  const [choisi, setChoisi] = useState<number | null>(null);
  if (jours.length === 0) return <Text style={{ color: ENCRE_DOUCE }}>Pas encore de pluie enregistrée.</Text>;
  const gauche = 30;
  const haut = 8;
  const bas = 20;
  const h = hauteur - haut - bas;
  const w = Math.max(largeur - gauche - 4, 10);
  const pasX = w / jours.length;
  const [, y1, pas] = bornes(0, Math.max(...jours.map((j) => j.v), 1), true);
  const y = (v: number) => haut + (1 - v / y1) * h;
  const graduations: number[] = [];
  for (let v = 0; v <= y1 + pas / 2; v += pas) graduations.push(v);
  const court = (j: string) => `${j.slice(8, 10)}/${j.slice(5, 7)}`;

  return (
    <View onLayout={(e) => setLargeur(e.nativeEvent.layout.width)}>
      <View
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => true}
        onResponderGrant={(e) => setChoisi(Math.min(jours.length - 1, Math.max(0, Math.floor((e.nativeEvent.locationX - gauche) / pasX))))}
        accessibilityLabel={`Pluie par jour, ${jours.length} jours`}
      >
        {largeur > 0 && (
          <Svg width={largeur} height={hauteur} pointerEvents="none">
            {graduations.map((v) => (
              <Line key={v} x1={gauche} x2={gauche + w} y1={y(v)} y2={y(v)} stroke={GRILLE} strokeWidth={1} />
            ))}
            {graduations.map((v) => (
              <SvgText key={`l${v}`} x={gauche - 6} y={y(v) + 4} fontSize={11} fill={ENCRE_DOUCE} textAnchor="end">
                {fmt(v, 0)}
              </SvgText>
            ))}
            {jours.map((j, i) => {
              const bw = Math.max(pasX - 2, 1); // 2 px d'espace entre les barres
              const hb = Math.max(h - (y(j.v) - haut), j.v > 0 ? 1.5 : 0);
              return (
                <Rect key={j.jour} x={gauche + i * pasX + 1} y={haut + h - hb} width={bw} height={hb} rx={Math.min(4, bw / 2)} fill={SERIES[0]} opacity={choisi == null || choisi === i ? 1 : 0.45} />
              );
            })}
            {[0, jours.length - 1].map((i) => (
              <SvgText key={`d${i}`} x={gauche + i * pasX + pasX / 2} y={hauteur - 5} fontSize={11} fill={ENCRE_DOUCE} textAnchor={i === 0 ? 'start' : 'end'}>
                {court(jours[i].jour)}
              </SvgText>
            ))}
          </Svg>
        )}
      </View>
      <Text style={{ color: ENCRE_DOUCE, fontSize: 13, minHeight: 18 }}>
        {choisi != null ? `${court(jours[choisi].jour)} : ${fmt(jours[choisi].v, 1)} ${unite}` : 'Touchez une barre pour lire la pluie du jour.'}
      </Text>
    </View>
  );
}
