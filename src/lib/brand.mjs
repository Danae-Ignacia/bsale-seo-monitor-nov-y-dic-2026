// Búsquedas de marca: contienen "bsale" o son variantes mal escritas frecuentes.
export const BRAND = /bsale|^b ?sale|^be ?sale|^basale|^bssle|^bsle|^bsake|^baale|^basle|^betsale|^bsal$|^bsales$/i;
export const isBrand = (q) => BRAND.test(String(q).trim());
