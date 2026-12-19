// Commit messages follow Conventional Commits (see CLAUDE.md).
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'header-max-length': [2, 'always', 72],
  },
}
