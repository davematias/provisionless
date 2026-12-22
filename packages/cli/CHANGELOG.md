# Changelog

## Migration notes

The CLI npm package was renamed from `provisionless` to `@provisionless/cli`. The `provisionless`
command, `provisionless-vX.Y.Z` release tags, and deploy artifact names are unchanged. Install or
upgrade with `npm install -g @provisionless/cli` (or `npx @provisionless/cli`); the old
`provisionless` package is deprecated and receives no further versions.

## [0.8.1](https://github.com/davematias/provisionless/compare/provisionless-v0.5.0...provisionless-v0.8.1) (2026-12-22)


### Bug Fixes

* **release:** link CLI releases to the monorepo release train ([#168](https://github.com/davematias/provisionless/issues/168)) ([3fadc10](https://github.com/davematias/provisionless/commit/3fadc10bd1a7cdee362eed63294458a7495fedbe))

## [0.5.0](https://github.com/davematias/provisionless/compare/provisionless-v0.4.0...provisionless-v0.5.0) (2026-12-17)


### Features

* **cli:** add Cloudflare DNS support to deploy ([#150](https://github.com/davematias/provisionless/issues/150)) ([567084a](https://github.com/davematias/provisionless/commit/567084a4efd8dfd76a35b01b4bba82814ac867d0))


### Bug Fixes

* **cli:** retry transient e2e verification failures ([#152](https://github.com/davematias/provisionless/issues/152)) ([c43c9e3](https://github.com/davematias/provisionless/commit/c43c9e39b8f0fbd2322d849e4534fd8b7c571ae0))

## [0.4.0](https://github.com/davematias/provisionless/compare/provisionless-v0.3.0...provisionless-v0.4.0) (2026-12-14)


### Features

* **cli:** publish CLI as @provisionless/cli ([#137](https://github.com/davematias/provisionless/issues/137)) ([ecb432d](https://github.com/davematias/provisionless/commit/ecb432df38d4ce699addd018eee271cd907b6591))

## [0.3.0](https://github.com/davematias/provisionless/compare/provisionless-v0.2.0...provisionless-v0.3.0) (2026-12-14)


### Features

* **api:** add structured request and access logs ([#103](https://github.com/davematias/provisionless/issues/103)) ([ed445cb](https://github.com/davematias/provisionless/commit/ed445cbcb2c144c0b73ad85adfc24cdcf089768c))
* **cli:** add an API-only deploy mode ([#122](https://github.com/davematias/provisionless/issues/122)) ([a0b34f8](https://github.com/davematias/provisionless/commit/a0b34f8df7dd5d9f0aaf61bea56f155ea4dd3eb3))
* **cli:** add deploy permission preflight ([#105](https://github.com/davematias/provisionless/issues/105)) ([11fd37f](https://github.com/davematias/provisionless/commit/11fd37fa359adc4f219b14e75cf4fa6fb91d9d12))
* **cli:** allow overriding Lambda memory on deploy ([#120](https://github.com/davematias/provisionless/issues/120)) ([c5ea62a](https://github.com/davematias/provisionless/commit/c5ea62ad12e6d85128b13ddc311b6247ab01b194))


### Bug Fixes

* **cli:** delete log groups after teardown ([#134](https://github.com/davematias/provisionless/issues/134)) ([24041e3](https://github.com/davematias/provisionless/commit/24041e370b25aae2fc52fd585f76adde903b8172))
* **cli:** send CloudWatch resource policies without a policy name ([#121](https://github.com/davematias/provisionless/issues/121)) ([0a66f61](https://github.com/davematias/provisionless/commit/0a66f6119c7d872599bb80f0a4b6415972469094))

## [0.2.0](https://github.com/davematias/provisionless/compare/provisionless-v0.1.1...provisionless-v0.2.0) (2026-11-11)


### Features

* **cli:** add a per-deployment CloudWatch dashboard ([#102](https://github.com/davematias/provisionless/issues/102)) ([818d619](https://github.com/davematias/provisionless/commit/818d619a11a818fd9343b219e8e3f4565cb29acf))
* **cli:** add a revalidation dead-letter queue ([#99](https://github.com/davematias/provisionless/issues/99)) ([bca9c88](https://github.com/davematias/provisionless/commit/bca9c889062d53c4d520235249cfd7cb625f42cb))
* **cli:** add CloudWatch alarms with SNS notifications ([#98](https://github.com/davematias/provisionless/issues/98)) ([7ce2064](https://github.com/davematias/provisionless/commit/7ce206466f69c9da0057a52dcbe982c8f313100f))
* **cli:** add deployment discovery and status commands ([#94](https://github.com/davematias/provisionless/issues/94)) ([5cb7fac](https://github.com/davematias/provisionless/commit/5cb7facf1c9e967054de0009d7ee0fefb7429eb3))
* **cli:** manage Lambda log group retention ([#96](https://github.com/davematias/provisionless/issues/96)) ([aedde54](https://github.com/davematias/provisionless/commit/aedde54a5deccb91bffdbd009814dac12653e8a5))
* **cli:** tag provisioned AWS resources ([#92](https://github.com/davematias/provisionless/issues/92)) ([e4cb231](https://github.com/davematias/provisionless/commit/e4cb231075beee721c0adda1ad56627fbd99cd51))

## [0.1.1](https://github.com/davematias/provisionless/compare/provisionless-v0.1.0...provisionless-v0.1.1) (2026-11-03)


### Bug Fixes

* **cli:** include the license in the npm package ([#90](https://github.com/davematias/provisionless/issues/90)) ([8c55472](https://github.com/davematias/provisionless/commit/8c55472e84cc6d88bd94188a16c1fd6e2d1ec08d))

## 0.1.0 (2026-11-03)


### Features

* **cli:** ship and consume deploy artifacts from releases ([#83](https://github.com/davematias/provisionless/issues/83)) ([14b68a8](https://github.com/davematias/provisionless/commit/14b68a82a7f1bff993aeae1a324ee891752e90b5))
