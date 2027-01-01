# The Argonauts documentation

**CSE370 · Alpha through M5 · 28 December 2026**

Start with [the project guide](PROJECT.md) for the nine features and their owners. See [verification](PROJECT.md#verification-record) for outstanding checks and [the roadmap](PROJECT.md#roadmap) for Beta plans.

## Install and operate

- [New installation](setup/SETUP-Shared-Steps.md#fresh-installation) · [Existing checkout](setup/SETUP-Shared-Steps.md#upgrade-an-existing-checkout) · [Troubleshooting](setup/SETUP-Shared-Steps.md#troubleshooting)
- Platform prerequisites for [CachyOS](setup/SETUP-Linux-CachyOS.md), [macOS](setup/SETUP-macOS.md) and [Windows](setup/SETUP-Windows.md)
- [Host a beta for testers](setup/SETUP-Beta.md)
- [Switch between normal and demo databases](setup/SETUP-Shared-Steps.md#choose-the-database) · [Demo guide](../dummy-data/README.md) · [Roster and reference results](../dummy-data/PLAN.md)

## Understand the implementation

| Guide | Contents |
| --- | --- |
| [Web client](CLIENT.md) | Screen routes, controls, local time and responsive behavior |
| [API](API.md) | Methods, inputs, responses, permissions and conflicts |
| [Design decisions](design/DESIGN-DECISIONS.md) | Events, calendar, timer transitions, score examples, streaks and ranks |
| [Database](design/database/SCHEMA.md) | ER diagram, table dictionary, migrations 001–015, views and transactions |
| [Development log](DEVELOPMENT-LOG.md) | Chronological decisions, including rules replaced later |
| [Interface drafts](design/mockups/ARGONAUTS-MASTER-DOCUMENTATION.md) | Original concept images, retained as design history |

[Back to the repository guide](../README.md)
