# Heritage D3f Beer Detail

The [approved handoff](https://drive.google.com/file/d/1TFrZNrpSqCfaq36Eb-_sWrTzI3yU9haq/view) and [artwork package](https://drive.google.com/drive/folders/13CLKtVTMReLDEX6-cYtZR2kxRzMVWs1E) define the detail layout. The four-tab navigation remains unchanged.

## Artwork

The ten Day/Night masters matched the [approved manifest](https://drive.google.com/file/d/1OUL5VOnfhK0AdX7bianJ4jNbFH0k0Efg/view) SHA-256 values. Bundled images are transparent 256 px derivatives created with `sips -Z 256`. Existing UI-01, UI-03, DC-01, AV-10 and VISA-01 derivatives are reused.

| Asset       | Master SHA-256                                                     | Bundled SHA-256                                                    |
| ----------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| BD-01 day   | `ac4bfe7f2628efa75448f917ca00b855e0c492d1a938df7b5ea21124672370a2` | `a7f0c6672194714434482fcff1b9331f176f3af7e59b6421ee2abf4231e6e4a9` |
| BD-02 day   | `8f364d2c1445c1a89cff389074b685dd64d6673170d969da6197aeed59c172e3` | `442518c11fd6ec278b1f6fa06cb81ef26ecfcf706fc06b44480607dfb9d56097` |
| BD-03 day   | `b578285fce10cb2810beb5527be83a8de0c66cad4ac51a785357533937cbe065` | `01d4adaaec0edfebcffe69a4b331de6b6585d9c3412ed3b421f0a01553170070` |
| BD-04 day   | `414386c0425dafe41d723569d0129701f9fb142d0b4374a2a372aa7acfc2fcb4` | `65e8de0ad3cda063c6f9ff9b234177713f01005b1b1927d1cb0361d4c2af1fac` |
| BD-05 day   | `6adc4f9ea03c05aeae90be146859def66a13dc98d121939dfb94e41e3eec2a91` | `66487d7c997b33784a39e83e8630b5601ae7694bd0d778aa2e524303a65eed03` |
| BD-01 night | `7475b7d72b70e5b501458b35e930dfb55e49d466236a83fce7f5d019e7c1cb49` | `5f8afa611c190dbba038d417799afeaa97532221fe8ae34cbce93d0eb4cf0589` |
| BD-02 night | `050a3219d7ffff50b6130aa7ebff39d0ee0770a45fd1b2573118bb1f95da64da` | `0360cfb2e1cf131639ef97d026e9f04ec88c0646a179c9aaf41f9bb9e19f4b69` |
| BD-03 night | `b1f0436f04d9a3d3d445ab526209365c08ab3945990857013c8b54f91b2f99c1` | `99c985812a49437e334586d7246beba1d4376fbeff0a4cd1e1bdc3e9805bd840` |
| BD-04 night | `d835ba8798318e7e24a48eeed9136d10bb8e09dbea1bd528a2dbc698775d0d2a` | `071d6d0143cbb2eaaac2a8c7287e9eca432105e8dba7927b32b09f86a7e82b14` |
| BD-05 night | `d1f8070ea55d775067b8ed69ad013b6ea1c98164cdda9f98eefd4f40487539b7` | `ec51e1f7f18184036a26d5e33d20bdaeeba61e386f09710a488cb03999cfc161` |

## Behavior

The shared artwork slot accepts explicitly approved product and category/style images, in that order, with AV-10 as the default. The current catalog contract supplies no verified art associations, so no product or style mapping is assigned. Artwork never determines progress or earned state.

The existing authenticated mutations and save confirmation remain in use. Collection progress comes from server badge responses and known membership links. The current response supplies a ratio, so the screen does not invent a count. Brewery, category and collection links use their returned IDs.

## Acceptance

The iPhone 18 Pro Max synthetic Alex session passed Day and Night navigation and reversible like interactions. The cached native build was reused. The existing D3e session was replaced with owner approval.

Initial simulator and in-flow screenshot captures showed the splash screen. A later Maestro capture and primary-display simctl captures showed Beer Detail in both appearances, consistent with the accessibility hierarchy; the cause of the earlier captures remains unconfirmed. The Night capture must be taken after the appearance transition settles. In Night, the Tried action shares its background color with the action panel. The selected Xcode installation has no Simulator app bundle, although CoreSimulator and Maestro work. Dedicated iPhone 17e and Android acceptance remain deferred.

The local mobile check passed lint, formatting, TypeScript, all scripted suites and 236 Jest tests across 39 suites. An initial check stopped on three unused declarations, which were removed before the successful run.

## Workflow follow-up

On iOS 27.2, the iPhone 18 Pro Max and iPhone 17e ran concurrently with
separate Metro listeners (8081 and 8082) and synthetic accounts. The 17e
passed Home, category and Beer Detail flows. Primary display captures
showed Local Demo IPA in light and dark appearance after the transition;
the capture helper confirmed the title in two consecutive frames. The
earlier splash mismatch remains unexplained. The 17e's original accessibility
text size and dark appearance were restored after verification.

The selected Xcode was `/Applications/Xcode.app/Contents/Developer`.
DeviceHub was present under `Contents/Applications`; the expected
`Developer/Applications/Simulator.app` was absent. CoreSimulator worked
headlessly. Restore the missing graphical component through the Xcode
distributor if it is required; no installation or Xcode selection was changed.
