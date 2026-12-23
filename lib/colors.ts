import type { Client } from './types';

/**
 * Cores dos clientes, na ordem em que o app as distribui (vizinhas são bem diferentes).
 * strong = letra e destaque; soft = fundo das iniciais; dot = bolinha no modo escuro.
 */
export const PEOPLE = [
  { strong: '#2E5C2E', soft: '#E1EBE0', dot: '#84BA8E' }, // esmeralda
  { strong: '#5B525C', soft: '#EBE6EC', dot: '#959099' }, // quartzo-fumê
  { strong: '#6E4604', soft: '#F0E6DB', dot: '#A6744A' }, // âmbar-escuro
  { strong: '#085362', soft: '#DBEBF0', dot: '#77CED7' }, // petróleo
  { strong: '#89574A', soft: '#F4E4E0', dot: '#EEAC93' }, // terracota
  { strong: '#3D6998', soft: '#DFE9F4', dot: '#5984B2' }, // safira
  { strong: '#612948', soft: '#F2E3EA', dot: '#E8A8C7' }, // granada
  { strong: '#6B6A25', soft: '#E9E9DB', dot: '#828364' }, // peridoto
  { strong: '#855989', soft: '#F1E8F2', dot: '#996F9D' }, // ametista
  { strong: '#434034', soft: '#EAE8E0', dot: '#BEBFB4' }, // ônix
  { strong: '#317368', soft: '#DCECE8', dot: '#379189' }, // jade
  { strong: '#433C72', soft: '#E7E6F4', dot: '#AEBAF5' }, // tanzanita
];

/** Cores antigas, de quem foi cadastrado antes da paleta nova. */
const OLD: Record<string, string> = {
  '#007834': '#2E5C2E',
  '#0465AF': '#3D6998',
  '#714CA6': '#433C72',
  '#9B3B6E': '#855989',
  '#905300': '#6E4604',
  '#007A7C': '#317368',
};
export function recolor(c: Client): Client {
  const color = OLD[c.color.toUpperCase()];
  return color ? { ...c, color } : c;
}

const find = (color: string) => PEOPLE.find((p) => p.strong === color.toUpperCase());

/** Variáveis de cor da pessoa, lidas por .avatar e .person-dot em globals.css. */
export function personVars(color: string): { [k: `--${string}`]: string } {
  const p = find(color);
  return { '--strong': color, '--soft': p?.soft ?? `${color}26`, '--dot': p?.dot ?? color };
}

/** Cor do próximo cliente: a menos usada; no empate, a primeira da ordem. */
export function nextColor(clients: Pick<Client, 'color'>[]): string {
  const uses = PEOPLE.map((p) => clients.filter((c) => c.color.toUpperCase() === p.strong).length);
  return PEOPLE[uses.indexOf(Math.min(...uses))].strong;
}
