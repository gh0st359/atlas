# Using Atlas safely

Atlas 1.3.0 is an early-access preview. A task can make an unlimited number of model requests by default. Monitor usage and set provider spending limits. Use a trusted folder with backups. Start with **Chat** and select the files you want to share. Choose an agent mode only when you want Atlas to inspect your workspace or take actions.

- Read the proposed change or command before approving it. Commands, custom providers, language servers and integrations run with your account permissions. Temporary file copies and workspace checks do not isolate a process from the rest of your computer.
- Review endpoint addresses, tool configurations and project instructions. Treat web pages, downloaded documents and model suggestions as untrusted input. Keep sensitive credentials outside the workspace.
- Use **Default** when working with unfamiliar sites, files or tools. **Full access** authorizes subsequent Agent tools in this desktop chat, including commands outside the workspace and actions in signed-in tabs. Stop with **Esc** before switching back to Default.
- Check the address, proposed actions and typed values for every browser request. A signed-in site can change your account or submit data. Press **Esc** or **Take over** to stop further actions. Protections for common password, card and other sensitive fields cannot recognize every page or prevent a site from sharing information. Handle sensitive steps yourself.
- Review the [privacy guide](PRIVACY.md) before connecting a provider. If a credential has been exposed, revoke it with the provider and replace it.
- Download from the [official release page](https://github.com/gh0st359/atlas/releases/tag/v1.3.0) and verify the [checksums](https://github.com/gh0st359/atlas/blob/main/docs/releases/1.3.0-SHA256SUMS). A checksum can detect a damaged download. It does not establish a publisher identity. The Mac app lacks Apple notarization and the Windows packages lack publisher signatures. Keep system protections enabled.

## Reporting a security concern

Please keep sensitive reports private. Use **Security → Report a vulnerability** on GitHub when available. If that option is unavailable, request a private reporting channel from [the maintainer](https://github.com/gh0st359) through a generic issue titled “Private security contact requested”. Omit technical details, affected files and examples from that public request.

In a private report, include the Atlas version, operating system, impact and a minimal example with synthetic data. Never include real credentials or private session histories. For ordinary bugs, use the issue templates. Check the newest preview before reporting an issue seen in an older build.
