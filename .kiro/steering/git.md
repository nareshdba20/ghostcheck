# Git and GitHub

- **Repo:** https://github.com/nareshdba20/ghostcheck (public, branch `main`).
- **Account:** always commit and push as **nareshdba20**. Never use the `evozn` account (admin@evozn.com) for this repo, even though it is the global git identity on this machine.
- The repo-local git config sets the identity, so the global one is never used here:
  - `user.name` = `nareshdba20`
  - `user.email` = `143151970+nareshdba20@users.noreply.github.com` (GitHub's private no-reply address)
- **Remote:** `git@github-personal:nareshdba20/ghostcheck.git`. `github-personal` is an alias in `~/.ssh/config` that uses the key `~/.ssh/id_github_personal`. Never use the `github-evozn` alias or an HTTPS remote for this repo.
- To confirm the key before pushing, run `ssh -T git@github-personal`. It must say "Hi nareshdba20!".
- Before every commit, check `git config user.name` shows `nareshdba20`.
- Show the commit message to the user before committing.
- Never commit: the rules PDF, model files, recordings, `data/`, `.env`.
