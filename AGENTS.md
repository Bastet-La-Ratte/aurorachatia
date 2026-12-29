<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Mobile installation uses a manifest and local icons only, without an app-shell service worker, because offline use was not requested.
- Apply safe-area insets once on the document body; full-height chat layouts subtract those insets from the dynamic viewport, while fixed mobile menus handle their own insets.

- Use the Lovable AI Gateway SDK with literal model dispatch; the generated contracts validate each native surface.
- Persist chat-model preference in the profile and response model IDs in messages; server metadata identifies the actual model.
