# Contributing

Thanks for helping. The most useful thing you can add is another landlord: the [landlord kit](kit/README.md) takes you through it.

## Set up

You need Node 22.18 or later, Git and Google Chrome.

```bash
npm install
npm run setup
npm run dev
```

Full Circle is then at http://localhost:8080, and the landlords at 8081 to 8084.

## Before you open a pull request

Run these. The last two need `npm run dev` running in another terminal.

```bash
npm run types
npm test
npm run e2e
npm run conformance
```

If you changed how the sites look, run `node scripts/pictures.mjs` to retake the pictures in the README.

## Rules that must not break

These keep tenants safe, and tests cover the first four.

1. **A household's needs never leave its landlord's server.** Bridge files are public, so matching happens on the server.
2. **Nothing reaches a landlord until the visitor allows it.**
3. **Only code finds rings.** Text from a landlord or a model can't add a home, a match or a ring.
4. **A landlord that doesn't answer is "not checked", never "no match".**
5. **Agents prepare, people decide.** An agent can't save needs, allow a landlord or send a proposal.
6. **Never call a proposal an approval.** Each household needs written permission from its own landlord.

## Style

- Write for a tenant, in plain words. Say what happens and what to do next.
- Use made-up people and homes only, even in tests.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), such as `fix(search): keep the ring in view`.
- `vendor/` holds the organisers' runtime at a fixed version. Don't edit it.
