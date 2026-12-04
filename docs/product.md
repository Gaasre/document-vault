# Product scope (v1)

Document Vault is a small, self-hosted web app where one household keeps all its documents, finds any of them in seconds, and downloads it.

**The problem.** When a household needs a paper, it can't find it. An ID scan, a payslip, a rental contract or a tax letter sits in a chat, a phone's camera roll, an email or a drawer. Existing self-hosted tools solve this but bring correspondents, storage paths, workflows and settings that a household of two never needs.

**Goals.** Every household document lives in one place. Any document is found in seconds, even when nobody remembers what it was called. It is simple enough that everyone in the household actually uses it. The codebase is clean and documented enough to learn from.

## Who uses it

| Role   | Who                                                                          | What they can do                                                                                                                                                                                |
| ------ | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Person | Anyone or anything documents belong to: an adult, a child, the car, the flat | Nothing on their own. A person is a filter, never a permission.                                                                                                                                 |
| Member | A person who can sign in                                                     | Upload, edit, delete, search, preview and download, and change their own password. Everything is shared; there are no private documents.                                                        |
| Admin  | The first person, created on the setup screen of a fresh install             | Everything a member can do, plus managing the People list: adding people, letting them sign in or stopping it, setting new passwords, renaming and removing people. There is exactly one admin. |

There is one list of people. Members sign in with an email and a password the admin gives them, and can change it in Settings once they know their current one; the admin sets a new one only for someone who forgot theirs. There is no public sign-up and no email sending. One server is one household. Stopping someone's sign-in keeps them and their documents; a person is removed only once no documents belong to them.

## Documents

A document is one real-world paper made of one or more ordered files.

| Field  | Required     | Notes                                                                                                    |
| ------ | ------------ | -------------------------------------------------------------------------------------------------------- |
| Title  | Yes          | Prefilled from the first file's name                                                                     |
| Person | Yes          | One or more, such as both parents on a lease; used to filter                                             |
| Type   | Yes          | From an editable list that starts with Invoice, Contract, ID, Payslip, Tax, Medical, Insurance and Other |
| Date   | No           | The document's own date, not the upload date                                                             |
| Tags   | No           | Any number of free words                                                                                 |
| Files  | At least one | Ordered. PDF, JPG, PNG and HEIC get a preview and OCR; other formats are stored only                     |
| Text   | Automatic    | Read from the files, in English, French, German and Arabic, and used by search                           |

## What v1 does

- Upload by drag and drop or a normal file picker (which offers the camera on phones).
- One search box over titles, tags and the text inside files, with filters for person, type, tag and year. The list shows newest added first.
- Preview PDFs and photos in the browser; download the originals unchanged.
- Edit a document's details and add, remove or reorder its files; delete after confirming.
- Works in desktop and phone browsers, at home over the local address and from anywhere through a public HTTPS address such as a Cloudflare Tunnel subdomain.
- Installs as one Docker image with one data folder; updates by pulling a newer image, with the database upgraded automatically.
- Gives a home dashboard its numbers, such as documents, storage and what was added lately, through a read-only API key the admin makes in Settings.

## Out of scope for v1

Each of these was considered and left out on purpose. Adding one back needs a decision, not a drive-by pull request.

- AI, auto-tagging or suggestions
- Notifications, reminders, expiry dates and a dashboard inside the app
- Watched folders, email import and scanner integration
- Share buttons and public share links (download only)
- Private documents and per-person permissions
- Folders
- PWA and native mobile apps
- Interface translations and right-to-left layout
- Backup, export and trash (the data folder is easy to back up with the host's tools)
- Emergency access
- End-to-end encryption (the server is trusted; disk encryption is the host's job)
- Several households in one instance
- Performance targets checked in CI
