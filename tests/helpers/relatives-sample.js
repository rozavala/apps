// A FICTIONAL extended family for the Relatives view ("the Prueba family"): grandparents,
// three children, eight first cousins of the reader, a remarriage on each side, a
// divorce, a person with an unknown parent and great-grandparents for second cousins.
// Every name, date and place here is made up. Nothing in this repository comes from a real tree.
//
//                  Aurelio Prueba ═ Dolores Base                    Benito Ejemplar ═ ?
//                 ┌──────────┴──────────┐                          ┌──────┴──────┐
//   Elvira ═ Ramón Prueba ═ Inés    Teresa ═ Óscar Plantilla    Arturo ═ Rosa     Pedro
//          │       ┌──────────┬─────────┐     Marcos → Julián   Gloria, Elena
//       Hernán    Jorge     Rocío      Pablo ═ Elena Ejemplar
//   (Ignacio, Paz) (Nicolás, (Valentina, Joaquín (Lucas R1, Emma)
//                  Camila,    with Tomás, divorced;
//                  Diego)     Martina with Felipe)
//
// The kids' site reads it as Lucas (R1, born 2016); the family site as Valentina (R30, a grown-up).
// Camila's son Leo has no father in the tree (a family with a mother only).

const LUCAS = 'R1';
const VALENTINA = 'R30';

// id, given, surname, sex, birth year, death year
const PEOPLE = [
  ['R50', 'Aurelio', 'Prueba', 'M', 1895, 1970], ['R51', 'Dolores', 'Base', 'F', 1898, 1980],
  ['R52', 'Teresa', 'Prueba', 'F', 1928, 2000], ['R53', 'Óscar', 'Plantilla', 'M', 1926, 1999],
  ['R54', 'Marcos', 'Plantilla', 'M', 1955], ['R55', 'Julián', 'Plantilla', 'M', 1985],
  ['R10', 'Ramón', 'Prueba', 'M', 1925, 2005], ['R11', 'Elvira', 'Borrador', 'F', 1927, 1950], ['R12', 'Inés', 'Ensayo', 'F', 1935],
  ['R13', 'Hernán', 'Prueba', 'M', 1949], ['R14', 'Beatriz', 'Calco', 'F', 1951],
  ['R15', 'Ignacio', 'Prueba', 'M', 1978], ['R16', 'Paz', 'Prueba', 'F', 1981],
  ['R20', 'Jorge', 'Prueba', 'M', 1958], ['R21', 'Sonia', 'Modelo', 'F', 1960],
  ['R22', 'Nicolás', 'Prueba', 'M', 1985], ['R23', 'Laura', 'Ficticia', 'F', 1986], ['R24', 'Bruno', 'Prueba', 'M', 2015],
  ['R25', 'Camila', 'Prueba', 'F', 1988], ['R26', 'Leo', 'Prueba', 'M', 2018], ['R27', 'Diego', 'Prueba', 'M', 1990],
  ['R28', 'Rocío', 'Prueba', 'F', 1962], ['R29', 'Tomás', 'Simulado', 'M', 1959],
  ['R30', 'Valentina', 'Simulado', 'F', 1987], ['R31', 'Joaquín', 'Simulado', 'M', 1990],
  ['R32', 'Felipe', 'Inventado', 'M', 1963], ['R33', 'Martina', 'Inventado', 'F', 2000],
  ['R34', 'Héctor', 'Simulado', 'M', 1930, 2011], ['R35', 'Marta', 'Copia', 'F', 1933], ['R36', 'Irene', 'Simulado', 'F', 1962],
  ['R2', 'Pablo', 'Prueba', 'M', 1972], ['R3', 'Elena', 'Ejemplar', 'F', 1978], ['R1', 'Lucas', 'Prueba', 'M', 2016], ['R4', 'Emma', 'Prueba', 'F', 2019],
  ['R40', 'Arturo', 'Ejemplar', 'M', 1945, 2015], ['R41', 'Rosa', 'Molde', 'F', 1948],
  ['R42', 'Gloria', 'Ejemplar', 'F', 1975], ['R43', 'Raúl', 'Patrón', 'M', 1973], ['R44', 'Ana', 'Patrón', 'F', 2005], ['R45', 'Simón', 'Patrón', 'M', 2008],
  ['R46', 'Benito', 'Ejemplar', 'M', 1915, 1990], ['R47', 'Pedro', 'Ejemplar', 'M', 1950]
];

// family id, husband, wife, [children], { div }
const FAMILIES = [
  ['G1', 'R50', 'R51', ['R10', 'R52']],
  ['G2', 'R53', 'R52', ['R54']],
  ['G3', 'R54', null, ['R55']],
  ['G4', 'R10', 'R11', ['R13']],                 // Ramón's first marriage: Hernán is Pablo's half-brother
  ['G5', 'R10', 'R12', ['R20', 'R28', 'R2']],
  ['G6', 'R13', 'R14', ['R15', 'R16']],
  ['G7', 'R20', 'R21', ['R22', 'R25', 'R27']],
  ['G8', 'R22', 'R23', ['R24']],
  ['G9', null, 'R25', ['R26']],                  // Leo's father is not in the tree
  ['G10', 'R29', 'R28', ['R30', 'R31'], { div: 1995 }],
  ['G11', 'R32', 'R28', ['R33']],                // Rocío's second marriage
  ['G12', 'R34', 'R35', ['R29', 'R36']],
  ['G13', 'R2', 'R3', ['R1', 'R4']],
  ['G14', 'R40', 'R41', ['R42', 'R3']],
  ['G15', 'R43', 'R42', ['R44', 'R45']],
  ['G16', 'R46', null, ['R40', 'R47']]           // Benito's wife is not in the tree
];

function relatives() {
  const L = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8'];
  PEOPLE.forEach(([id, g, s, sex, born, died]) => {
    L.push(`0 @${id}@ INDI`, `1 NAME ${g} /${s}/`, `2 GIVN ${g}`, `2 SURN ${s}`, `1 SEX ${sex}`);
    if (born) L.push('1 BIRT', `2 DATE ${born}`, '2 PLAC Valparaíso, Chile');
    if (died) L.push('1 DEAT', `2 DATE ${died}`, '2 PLAC Santiago, Chile');
    FAMILIES.forEach(f => { if (f[1] === id || f[2] === id) L.push(`1 FAMS @${f[0]}@`); });
    FAMILIES.forEach(f => { if (f[3].includes(id)) L.push(`1 FAMC @${f[0]}@`); });
  });
  FAMILIES.forEach(f => {
    L.push(`0 @${f[0]}@ FAM`);
    if (f[1]) L.push(`1 HUSB @${f[1]}@`);
    if (f[2]) L.push(`1 WIFE @${f[2]}@`);
    f[3].forEach(c => L.push(`1 CHIL @${c}@`));
    if (f[4] && f[4].div) L.push('1 DIV', `2 DATE ${f[4].div}`);
  });
  L.push('0 TRLR');
  return L.join('\n') + '\n';
}

module.exports = { relatives, PEOPLE, FAMILIES, LUCAS, VALENTINA };
