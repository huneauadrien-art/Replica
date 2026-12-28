// Lecture d'un fichier .zip avec Node seul (l'image du NAS n'embarque aucune dépendance).

import { inflateRawSync } from 'node:zlib';

/** Contenu du fichier dont le nom finit par `fin`, ou null s'il est absent. */
export function extraireZip(zip: Buffer, fin: string): Buffer | null {
  // Le sommaire du zip se trouve à partir de la fin du fichier.
  const pied = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (pied < 0) throw new Error('fichier zip illisible');
  let p = zip.readUInt32LE(pied + 16);
  for (let n = zip.readUInt16LE(pied + 10); n > 0; n--) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error('sommaire du zip illisible');
    const methode = zip.readUInt16LE(p + 10);
    const taille = zip.readUInt32LE(p + 20);
    const longNom = zip.readUInt16LE(p + 28);
    const nom = zip.toString('utf8', p + 46, p + 46 + longNom);
    const local = zip.readUInt32LE(p + 42);
    if (nom.endsWith(fin)) {
      const debut = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const donnees = zip.subarray(debut, debut + taille);
      return methode === 0 ? donnees : inflateRawSync(donnees, { maxOutputLength: 200 * 1024 * 1024 });
    }
    p += 46 + longNom + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return null;
}
