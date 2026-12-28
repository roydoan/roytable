const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export type IdPrefix =
  | 'usr'
  | 'ws'
  | 'wm'
  | 'prj'
  | 'sec'
  | 'tok'
  | 'src'
  | 'rel'
  | 'vf'
  | 'att'
  | 'flt'
  | 'srt'
  | 'grp'
  | 'clr'
  | 'cmt'
  | 'rxn'
  | 'rev'
  | 'ntf'
  | 'vfld'
  | 'shv'
  | 'shb'
  | 'bmk'
  | 'tpl'
  | 'depcfg'
  | 'tdep'
  | 'fmail'
  | 'tm'
  | 'tmm'
  | 'bm'
  | 'perm'
  | 'rls'
  | 'aud'
  | 'snp'
  | 'trs'
  | 'wfr'
  | 'wfs'
  | 'scrr'
  | 'whk'
  | 'whl'
  | 'tbl'
  | 'fld'
  | 'vw'
  | 'wf'
  | 'scr'
  | 'doc'
  | 'drev'
  | 'dcmt'
  | 'dsh'
  | 'wdg'
  | 'itf'
  | 'pag'
  | 'itfc'
  | 'ext'
  | 'aip'
  | 'aic'
  | 'snc'
  | 'srun';

export function generateShortId(prefix: IdPrefix, length = 12): string {
  let body = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.floor(Math.random() * ALPHABET.length);
    body += ALPHABET[idx];
  }
  return `${prefix}_${body}`;
}

export function slugify(input: string): string {
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'item';
}
