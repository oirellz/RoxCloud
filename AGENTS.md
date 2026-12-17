# RoxCloud — Agent Instructions

## Project Overview
RoxCloud is a cloud storage web application using:
- HTML5, CSS3, and Vanilla JavaScript
- Supabase Authentication
- PostgreSQL
- Supabase Storage
- Vercel

## Development Rules
- Inspect existing code before making changes.
- Preserve existing functionality and visual identity.
- Do not migrate to another framework.
- Prefer clean, modular, and maintainable code.
- Avoid unnecessary dependencies.
- Fix root causes instead of temporary workarounds.
- Do not modify unrelated files.
- Maintain responsive layouts.

## UI/UX Rules
- Preserve the existing RoxCloud color palette.
- Maintain consistent typography and spacing.
- Support desktop, tablet, and mobile.
- Use consistent modals and notifications.
- Provide loading, empty, success, and error states.
- Keep the interface clean and intuitive.

## Security Rules
- Never expose secret or service_role keys.
- Keep Row Level Security enabled.
- Preserve private storage buckets.
- Use signed URLs for private files.
- Enforce user ownership for all operations.
- Never modify production data without approval.
- Never bypass security policies to fix bugs.

## Database Rules
- Inspect existing schema before making changes.
- Create separate SQL migrations when needed.
- Preserve existing user data.
- Do not execute production migrations automatically.
- Explain required manual Supabase configuration.

## Testing Rules
- Test new features and existing functionality.
- Check responsive layouts.
- Test error handling and edge cases.
- Verify user data isolation.
- Use test accounts and disposable test files.
- Never claim tests passed without evidence.

## Git Rules
- Do not commit or push automatically.
- Do not force push.
- Do not discard existing user changes.
- Suggest conventional commit messages.
- Update README.md when functionality changes.

## Completion Requirements
After each task, report:
1. Summary of changes.
2. Root cause of fixed bugs.
3. Modified files.
4. Required database migrations.
5. Actual testing results.
6. Known limitations.
7. Suggested commit message.

Communicate with the user in Indonesian.
Use English for code, comments, and commit messages.
