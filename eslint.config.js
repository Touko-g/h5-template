import antfu from '@antfu/eslint-config'

export default antfu({
  ignores: ['dist/**', 'docs/**'],
  markdown: false,
  stylistic: false,
  vue: true,
  rules: {
    'perfectionist/sort-imports': 'off',
    'perfectionist/sort-objects': 'off',
    'unicorn/prefer-dom-node-text-content': 'off',
    'vue/block-order': 'off',
    'vue/define-macros-order': 'off',
    'vue/max-attributes-per-line': 'off',
    'vue/no-v-html': 'off',
  },
})
