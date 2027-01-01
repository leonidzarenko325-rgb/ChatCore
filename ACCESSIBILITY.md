
# Accessibility

ChatCore aims to make its communication experience usable by as many people as possible, including people who use assistive technologies or alternative input methods.

This document describes the project's accessibility goals, supported environments, known limitations, and how to report accessibility barriers.

## Scope and Supported Environments

ChatCore has multiple user-facing components. Accessibility should be considered and tested separately for each one.

| Component | Environment | Accessibility Status |
| --- | --- | --- |
| Windows Desktop Client | Windows 10 and Windows 11; WPF | Accessibility is a project goal. Individual controls and workflows still require verification. |
| Web Client | Modern desktop and mobile browsers supported by the application | Accessibility is a project goal. Browser and assistive technology combinations require verification. |
| Backend/API | Cloudflare Workers and related services | The API has no user interface. User-facing clients are responsible for presenting its data accessibly. |

The exact set of supported operating system versions, browsers, screen readers, and assistive technology combinations may change as the project evolves.

Please consult the main README and release notes for current platform requirements.

## Accessibility Goals

The project intends to improve the following areas across its user interfaces:

- **Keyboard Access:** Core workflows should be usable without a mouse, with a visible and predictable focus indicator.
- **Screen Reader Support:** Interactive controls should expose meaningful names, roles, states, and descriptions through the accessibility APIs provided by the platform.
- **Readable Content:** Text should remain legible, and users should be able to use operating system or browser text-scaling features where the interface permits it.
- **Color and Contrast:** Information should not be communicated by color alone. Text and important controls should have sufficient contrast.
- **Predictable Interaction:** Controls should have clear labels, consistent behavior, and understandable validation and error messages.
- **Reduced Motion:** Animations and other motion effects should be limited or made avoidable where practical, especially when users request reduced motion through supported system or browser preferences.
- **Accessible Media and Status Updates:** Images, icons, notifications, connection states, and other non-text information should have appropriate text alternatives or announcements when relevant.

These are development goals, not a claim that every current screen or workflow already meets them.

## Current Limitations and Verification Status

Accessibility coverage is still being developed.

Unless a release explicitly documents and tests a capability, please do not assume that every part of ChatCore fully supports:

- Complete keyboard-only operation.
- Complete screen reader navigation and announcements.
- User-adjustable text size throughout every screen.
- Full high-contrast or forced-colors support.
- Reduced-motion preferences across all animations.
- Captions or text alternatives for every media type.

Some limitations may be specific to a particular client, screen, control, operating system version, or browser.

When reporting an issue, include the environment and affected workflow so it can be reproduced.

## Reporting an Accessibility Barrier

If you encounter an accessibility problem, please open an issue in the ChatCore GitHub repository:

[Open a New Issue](https://github.com/leonidzarenko325-rgb/ChatCore/issues/new)

Use a clear title, such as:

`Accessibility: keyboard focus is lost in the chat view`

Please include, where possible:

1. **Component:** Windows client or web client.
2. **Environment:** Operating system version, browser and version, and assistive technology used (if applicable).
3. **Affected Area:** The screen, control, or workflow.
4. **Expected Behavior:** What you expected to happen.
5. **Actual Behavior:** What happened instead.
6. **Steps to Reproduce:** A short sequence of steps.
7. **Supporting Material:** Screenshots, recordings, or relevant error messages, provided they do not expose private conversations, credentials, or other sensitive information.

You do not need to disclose a diagnosis or personal medical information to report an accessibility issue.

If you cannot use the issue tracker, you can use the contact method listed in the repository's README.

## Development and Review

Accessibility improvements should be considered during design, implementation, and review — not only after a feature is complete.

For user interface changes, contributors are encouraged to check:

- Whether all interactive elements can be reached and operated with the keyboard.
- Whether focus order is logical and focus remains visible.
- Whether controls have meaningful accessible names and states.
- Whether text and controls remain usable at increased text sizes.
- Whether color is the only way important information is conveyed.
- Whether animations can cause avoidable distraction.
- Whether errors and dynamic status changes are communicated clearly.

Where practical, test with the platform's built-in accessibility tools and at least one relevant screen reader.

Record the tested environment and any known gaps rather than making broad conformance claims without evidence.

## Standards and References

The project uses the following public guidance as references for ongoing improvements:

- [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/)
- [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/)
- [Microsoft Accessibility Documentation](https://learn.microsoft.com/en-us/windows/apps/design/accessibility/accessibility)
- [Windows UI Automation](https://learn.microsoft.com/en-us/dotnet/framework/ui-automation/ui-automation-overview)

Referencing these standards does not mean that ChatCore currently conforms to them.

---

ChatCore is an evolving project. This document will be updated as accessibility features are implemented and tested.
