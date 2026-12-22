import globals from 'globals';

const rules = {'no-undef':'error','no-unreachable':'error','no-unused-vars':'error','no-dupe-keys':'error','no-constant-binary-expression':'error','no-empty':['error',{allowEmptyCatch:true}]};
export default [
  {ignores:['dist/**','test-results/**','playwright-report/**']},
  {files:['js/**/*.js','sw.js'], languageOptions:{globals:{...globals.browser,...globals.serviceworker}}, rules},
  {files:['**/*.mjs'], languageOptions:{globals:{...globals.node,...globals.browser}}, rules}
];
