# ChatCore Website

The official website for ChatCore, an open-source messaging project focused on personal chats and channels.

**Current website version:** ChatCore 0.3.1  
**Website:** https://chatcore.pages.dev/  
**Main repository:** https://github.com/leonidzarenko325-rgb/ChatCore

## Overview

This directory contains the static website for ChatCore. It introduces the project, presents its features and supported platforms, links to downloads and community resources, and provides a support form that prepares a GitHub Issue.

The website is implemented as a static page. Its markup, styles, and client-side scripts are contained in `index.html`; legal documents are in `legal.html`.

## Project Structure

```text
website/
├── index.html
├── legal.html
└── README.md
```

- `index.html` — main landing page, styles, translations and client-side behavior.
- `legal.html` — legal information and policy documents.
- `README.md` — website documentation.

## Technologies

- HTML5
- CSS
- Vanilla JavaScript
- Google Fonts: DM Sans and Manrope

No frontend framework, package manager, or compilation step is required.

## Features

- Russian and English translations.
- Responsive layout and dark purple visual theme.
- Project overview and feature descriptions.
- Version history and GitHub Releases links.
- FAQ and support form for preparing GitHub Issues.
- Contributor recruitment information.
- Community links.
- Snow and cookie-preference interface elements.
- Legal documents.

## Local Development

You can open `index.html` directly in a browser.

Alternatively, run a local HTTP server from the repository root:

```bash
python -m http.server 8000 --directory website
```

Open `http://localhost:8000` in your browser.

## Cloudflare Pages Deployment

The website is intended to be deployed as a static site using Cloudflare Pages.

For a Git-connected Pages project:

1. Select the ChatCore repository.
2. Set the production branch to `master`.
3. Leave the build command empty.
4. Set the build output directory to `website`.
5. Deploy the project.

Verify that both `/` and `/legal.html` load correctly after deployment.

## Backend Integration

ChatCore uses Cloudflare Workers and D1 for server-side functionality.

The website provides information and links to the product. The current landing page does not require a local backend service or frontend build to run.

See the backend documentation:

- [Backend README](../Backend/README.md)
- [Deployment Guide](../Backend/DEPLOYMENT.md)
- [API Integration](../docs/API-INTEGRATION.md)

**Security:** Never put API secrets, access tokens, database credentials, or other private values in website HTML or JavaScript. Anything shipped to a browser is public.

## Updating the Website

When making changes:

1. Edit the relevant HTML, CSS, or JavaScript.
2. Keep Russian and English translations synchronized.
3. Check navigation and external links.
4. Test responsive layouts.
5. Verify that `legal.html` is accessible.
6. Test locally before deployment.
7. Update version information only when it matches an actual release.

## Contributing

Contributions to the ChatCore website are welcome.

- Keep changes focused and explain their purpose.
- Preserve accessibility and keyboard navigation.
- Avoid unnecessary dependencies.
- Never commit credentials or private data.
- Test affected pages before submitting changes.

See the repository's [Contributing Guide](../CONTRIBUTING.md).

Report bugs through [GitHub Issues](https://github.com/leonidzarenko325-rgb/ChatCore/issues).

## Community

- [GitHub Repository](https://github.com/leonidzarenko325-rgb/ChatCore)
- [GitHub Releases](https://github.com/leonidzarenko325-rgb/ChatCore/releases)
- [GitHub Discussions](https://github.com/leonidzarenko325-rgb/ChatCore/discussions)
- [Discord](https://discord.gg/4YUgqFg7v)
- [X](https://x.com/ChatCoreProject)
- [Website](https://chatcore.pages.dev/)

## License

This website is part of the ChatCore repository. See the repository's [LICENSE](../LICENSE) file for applicable license terms.
