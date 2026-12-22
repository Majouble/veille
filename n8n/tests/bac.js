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
// Sortie d'un nœud HTTP Request (v4) qui a reçu ce texte, selon ses réglages : le corps va dans le champ
// « outputPropertyName », ou « data » s'il n'est pas réglé.
function reponseTexte(workflow, nom, corps) {
  const r = workflow.nodes.find((n) => n.name === nom).parameters.options.response.response;
  if (r.responseFormat !== 'text') throw new Error(nom + " n'attend pas du texte");
  const champ = r.outputPropertyName || 'data';
  return { json: r.fullResponse ? { [champ]: corps, headers: {}, statusCode: 200, statusMessage: 'OK' } : { [champ]: corps } };
}
module.exports = { fonction, reponseTexte };
