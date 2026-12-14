# Changelog

## [0.5.0](https://github.com/davematias/provisionless/compare/provisionless-monorepo-v0.4.0...provisionless-monorepo-v0.5.0) (2026-12-14)


### Features

* **cli:** publish CLI as @provisionless/cli ([#137](https://github.com/davematias/provisionless/issues/137)) ([ecb432d](https://github.com/davematias/provisionless/commit/ecb432df38d4ce699addd018eee271cd907b6591))

## [0.4.0](https://github.com/davematias/provisionless/compare/provisionless-monorepo-v0.3.0...provisionless-monorepo-v0.4.0) (2026-12-14)


### Features

* **api:** add structured request and access logs ([#103](https://github.com/davematias/provisionless/issues/103)) ([ed445cb](https://github.com/davematias/provisionless/commit/ed445cbcb2c144c0b73ad85adfc24cdcf089768c))
* **api:** serve a Swagger UI page at /docs ([#128](https://github.com/davematias/provisionless/issues/128)) ([a0bc251](https://github.com/davematias/provisionless/commit/a0bc251f7518affe8f8c029e6d2bc699e889b0c9))
* **cli:** add an API-only deploy mode ([#122](https://github.com/davematias/provisionless/issues/122)) ([a0b34f8](https://github.com/davematias/provisionless/commit/a0b34f8df7dd5d9f0aaf61bea56f155ea4dd3eb3))
* **cli:** add deploy permission preflight ([#105](https://github.com/davematias/provisionless/issues/105)) ([11fd37f](https://github.com/davematias/provisionless/commit/11fd37fa359adc4f219b14e75cf4fa6fb91d9d12))
* **cli:** allow overriding Lambda memory on deploy ([#120](https://github.com/davematias/provisionless/issues/120)) ([c5ea62a](https://github.com/davematias/provisionless/commit/c5ea62ad12e6d85128b13ddc311b6247ab01b194))
* **mcp-server:** expose the API as agent tools ([#127](https://github.com/davematias/provisionless/issues/127)) ([9802ebb](https://github.com/davematias/provisionless/commit/9802ebb7b138538697ec1dd297a0ff249e7e43c0))


### Bug Fixes

* **admin:** upgrade OpenNext for Next.js 16.5 ([#133](https://github.com/davematias/provisionless/issues/133)) ([ddefed1](https://github.com/davematias/provisionless/commit/ddefed1aca81ffb0fc58543f108d85e06a8d4bf4))
* **cli:** delete log groups after teardown ([#134](https://github.com/davematias/provisionless/issues/134)) ([24041e3](https://github.com/davematias/provisionless/commit/24041e370b25aae2fc52fd585f76adde903b8172))
* **cli:** send CloudWatch resource policies without a policy name ([#121](https://github.com/davematias/provisionless/issues/121)) ([0a66f61](https://github.com/davematias/provisionless/commit/0a66f6119c7d872599bb80f0a4b6415972469094))

## [0.3.0](https://github.com/davematias/provisionless/compare/provisionless-monorepo-v0.2.1...provisionless-monorepo-v0.3.0) (2026-11-11)


### Features

* **cli:** add a per-deployment CloudWatch dashboard ([#102](https://github.com/davematias/provisionless/issues/102)) ([818d619](https://github.com/davematias/provisionless/commit/818d619a11a818fd9343b219e8e3f4565cb29acf))
* **cli:** add a revalidation dead-letter queue ([#99](https://github.com/davematias/provisionless/issues/99)) ([bca9c88](https://github.com/davematias/provisionless/commit/bca9c889062d53c4d520235249cfd7cb625f42cb))
* **cli:** add CloudWatch alarms with SNS notifications ([#98](https://github.com/davematias/provisionless/issues/98)) ([7ce2064](https://github.com/davematias/provisionless/commit/7ce206466f69c9da0057a52dcbe982c8f313100f))
* **cli:** add deployment discovery and status commands ([#94](https://github.com/davematias/provisionless/issues/94)) ([5cb7fac](https://github.com/davematias/provisionless/commit/5cb7facf1c9e967054de0009d7ee0fefb7429eb3))
* **cli:** manage Lambda log group retention ([#96](https://github.com/davematias/provisionless/issues/96)) ([aedde54](https://github.com/davematias/provisionless/commit/aedde54a5deccb91bffdbd009814dac12653e8a5))
* **cli:** tag provisioned AWS resources ([#92](https://github.com/davematias/provisionless/issues/92)) ([e4cb231](https://github.com/davematias/provisionless/commit/e4cb231075beee721c0adda1ad56627fbd99cd51))

## [0.2.1](https://github.com/davematias/provisionless/compare/provisionless-monorepo-v0.2.0...provisionless-monorepo-v0.2.1) (2026-11-03)


### Bug Fixes

* **cli:** include the license in the npm package ([#90](https://github.com/davematias/provisionless/issues/90)) ([8c55472](https://github.com/davematias/provisionless/commit/8c55472e84cc6d88bd94188a16c1fd6e2d1ec08d))

## [0.2.0](https://github.com/davematias/provisionless/compare/provisionless-monorepo-v0.1.0...provisionless-monorepo-v0.2.0) (2026-11-03)


### Features

* **cli:** ship and consume deploy artifacts from releases ([#83](https://github.com/davematias/provisionless/issues/83)) ([14b68a8](https://github.com/davematias/provisionless/commit/14b68a82a7f1bff993aeae1a324ee891752e90b5))

## 0.1.0 (2026-11-02)


### Features

* add baseline browser security headers ([#52](https://github.com/davematias/provisionless/issues/52)) ([a744388](https://github.com/davematias/provisionless/commit/a7443889b90c5eb454b2a4b8c30f329da005a580))
* add logo and brand assets ([#53](https://github.com/davematias/provisionless/issues/53)) ([7b7045b](https://github.com/davematias/provisionless/commit/7b7045bd998fe40cfcec4fd67d3d78e8d802595f))


### Bug Fixes

* **brand:** prevent wordmark clipping in the README ([#59](https://github.com/davematias/provisionless/issues/59)) ([bfa5ab2](https://github.com/davematias/provisionless/commit/bfa5ab28628de95b8773cd92e6e04455a2cf9c9e))
* **deps:** patch vulnerable body-parser and undici ([#47](https://github.com/davematias/provisionless/issues/47)) ([681f792](https://github.com/davematias/provisionless/commit/681f7921384bc9baccd1646125d73a5f700b2f58))
* validate email addresses and reset URLs without backtracking ([#49](https://github.com/davematias/provisionless/issues/49)) ([7d07707](https://github.com/davematias/provisionless/commit/7d077070ff3e4d5fbf0dee52c123c545df822916))
