# Browser testing

Flow Board is tested in a real Chromium browser with Playwright. Nothing in these tests is
mocked at the application level. The API, PostgreSQL database (PGlite behind the wire protocol), and frontend build all run as in
production (the API serves `FE/dist`).

## Running

```bash
npm run build                                         # FE/dist and BE/dist must exist
npm run test:e2e --prefix FE                          # all projects
PW_CHROMIUM_PATH=/path/to/chromium npm run test:e2e --prefix FE   # use a specific browser binary
```

`playwright.config.ts` starts `BE/dist/server.js` on port 5055 with a fresh in-memory PostgreSQL (PGlite behind the wire protocol)
database for each run. To test a deployed site instead, set `E2E_BASE_URL`. The suite then
does not start its own server, so run it only against a database you are allowed to write to.

## Projects

| Project | Device | Input | Notes |
| --- | --- | --- | --- |
| `desktop` | 1440×900 Chrome | mouse, keyboard | sidebar and public nav visible (lg and up) |
| `tablet` | iPad-class viewport | touch (CDP) | drawer and menu navigation |
| `mobile` | Pixel 7 | touch (CDP) | drawer and menu navigation |

Some tests are skipped in specific projects on purpose. A skip always names the reason, and the
behavior is covered in another project. For example, the Features dropdown exists only on
desktop, and the keyboard checks run on desktop and tablet.

## Coverage

- **Public site:** landing sections and calls to action, navigation and the Features menu,
  About, Pricing, FAQ, Privacy, and a contact form (validation and submission).
- **Auth:** signup and login validation, password rules, password visibility toggle, keyboard
  completion of the login form, session persistence across reload, logout, protected-route
  redirects, and return to the requested page after login.
- **Organizations:** create, edit, delete, name validation, switching, invite a registered user
  by username, see them, remove them. A member sees no admin controls. A non-member gets
  not-found.
- **Boards and cards:** create boards, navigate between them, delete with confirmation. Create,
  edit, change status, delete cards. Title required in both dialogs.
- **Drag and drop:** mouse drag through all three columns with persistence after reload. Keyboard
  pick-up and move to another column. Touch drag (tablet and mobile).
- **Failure handling:** a failed status change rolls the card back to its original column and
  shows the server message in an alert. A board that fails to load shows an error with retry.
  Cross-user isolation is checked.
- **Responsive:** sidebar fixed on desktop and drawer below the `lg` breakpoint. No horizontal
  page overflow on phone widths. Organization switcher fits on screen. Tablet "Done" column is at
  least 200px wide.
- **Themes:** light, dark, and system themes change the page and persist across reloads. Dark
  applies inside the workspace.
- **Accessibility basics:** dialogs close with Escape and return focus to the trigger. Icon-only
  controls have accessible names.
- **Console and network:** tests fail on uncaught page errors and on console errors, except
  the specific expected failures they declare (for example the simulated 500 in the rollback test).

## Latest result

Run on the final tree of branch `arena/27e766f3-flow-board-om`, after the security changes and the
react-router 7.18.8 upgrade. The per-project counts come from the Playwright JSON report.

| Project | Passed | Skipped | Failed | Flaky |
| --- | ---: | ---: | ---: | ---: |
| desktop | 41 | 2 | 0 | 0 |
| tablet | 41 | 2 | 0 | 0 |
| mobile | 39 | 4 | 0 | 0 |
| **Total** | **121** | **8** | **0** | **0** |

Total tests: 129 (121 passed, 8 skipped, 0 failed). Runtime: about 2.5 minutes. Browser: Chromium
131 (`@sparticuz/chromium`) with `--no-zygote`, because the sandbox has no root for a system
browser install. Earlier runs before the router upgrade had the same totals.

## Known gaps in browser coverage

- Tests run in Chromium only. Firefox and Safari are not tested.
- Touch drag is simulated with CDP touch events, not on a real phone.
- Visual regression (screenshot comparison) is not implemented.
- Contrast ratios are not measured by an automated audit tool.
- Real email delivery and password reset are not implemented, so they are not tested.
