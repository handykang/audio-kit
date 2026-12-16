# Releasing

`@handykang/audio-kit` is published to npm under the `@handykang` scope. The first release needs the scope to exist, so the npm account or organization named `handykang` must be the one publishing.

## From your machine

```bash
pnpm install
npm login
npm publish --access public
```

`prepublishOnly` runs the type check, the tests and the build first, and stops the publish if any of them fail. Try `npm publish --dry-run` first to see the file list.

## From GitHub Actions

1. Create an npm token that can publish to `@handykang` and save it as the `NPM_TOKEN` repository secret.
2. Bump `version` in `package.json`, update `CHANGELOG.md`, and merge to `main`.
3. Push a matching tag, for example `git tag v0.1.0 && git push origin v0.1.0`.

The Release workflow checks that the tag matches `package.json`, runs the checks and publishes with provenance.

## After the first release

Point users of the old package to the new one:

```bash
npm deprecate handy-audio-utils "Renamed to @handykang/audio-kit"
```
