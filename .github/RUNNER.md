# Self-hosted runner for the agent pipeline

`agent-pipeline.yml` runs its `pipeline` job on a self-hosted runner (`roman-wsl`, label `kiro`)
on Roman's WSL machine, because Kiro API keys are disabled. `ci`, `deploy`, and the `merge` job
stay on GitHub-hosted runners.

- Runs as the dedicated Linux user `kiro-runner`, which cannot read `/home/roman` (no AWS
  profiles, no work files). It has its own Kiro login (personal Builder ID), Kiro CLI, semgrep,
  gitleaks, and Playwright browsers in `~kiro-runner`.
- Service: `systemctl status actions.runner.ramenNoodles1998-macro-tracker.roman-wsl`.
  The machine must be on; queued jobs wait for it.
- Re-login if Kiro auth expires:
  `sudo -u kiro-runner -H ~kiro-runner/.local/bin/kiro-cli login --use-device-flow`
- Remove: `cd ~kiro-runner/actions-runner && sudo ./svc.sh uninstall`, then
  `sudo -u kiro-runner ./config.sh remove --token <token from repo Settings > Actions > Runners>`.
- Never make this repo public while the runner is attached: anyone able to trigger a workflow
  would run code on this machine.
