import contract from './app-build-contract.json';

export const LANGUAGES: Array<{ code: string; name: string; dir: 'ltr' | 'rtl' }> =
  contract.languages.map(({ code, name, dir }) => ({
    code,
    name,
    dir: dir as 'ltr' | 'rtl',
  }));

export const DEFAULT_LANGUAGE = contract.defaultLanguage;