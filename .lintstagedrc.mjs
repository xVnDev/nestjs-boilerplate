export default {
  '*.{ts,js,mjs,cjs}': ['oxlint --type-aware --fix', 'prettier --write'],
  '*.{json,md,yml,yaml}': ['prettier --write'],
};
