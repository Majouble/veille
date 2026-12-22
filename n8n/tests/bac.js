// Exécute le code d'un nœud Code dans les mêmes conditions que n8n : un contexte isolé qui n'offre que les fonctions
// de JavaScript et celles que n8n y ajoute (task runner, getNativeVariables). Ni URL, ni URLSearchParams, ni fetch.
const vm = require('vm');
const OFFERTES = () => ({
  Buffer, setTimeout, setInterval, setImmediate, clearTimeout, clearInterval, clearImmediate,
  btoa, atob, TextDecoder, TextEncoder, FormData, console,
});
const VERROUS = [
  'globalThis.global = globalThis',
  'Object.getPrototypeOf = () => ({})', 'Reflect.getPrototypeOf = () => ({})',
  'Object.setPrototypeOf = () => false', 'Reflect.setPrototypeOf = () => false',
  'Object.defineProperty = () => ({})', 'Object.defineProperties = () => ({})',
  '[Object, Function, Array, String, Number, Boolean, RegExp, Error, Promise, Symbol, Map, Set, Date, JSON, Math, Reflect].forEach((c) => Object.freeze(c))',
].join(';\n');
function fonction(parametres, corps) {
  const contexte = vm.createContext(OFFERTES());
  vm.runInContext(VERROUS, contexte);
  return vm.runInContext(`(function (${parametres.join(', ')}) {\n${corps}\n})`, contexte);
}
module.exports = { fonction };
