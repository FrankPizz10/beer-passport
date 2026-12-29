# Heritage D3e Login

The [approved handoff](https://drive.google.com/file/d/18FkZQLhEgrVjjiemKg52sBEEPtTArvOv/view) specifies the Day and Night layout. Login reuses HERO-01 and UI-01 from the [Home artwork](heritage-home.md). The [approved Login package](https://drive.google.com/drive/folders/1j3RK3vgdHs5lri0dLIg1_ibkgiUFKHL4) supplies the mail, lock and eye masters and [manifest](https://drive.google.com/file/d/1Q8JXS6hX9Eq2KvLu0zHDRQ8Th0n_ZvU_/view). The downloaded master bytes matched the manifest SHA-256 values. Transparent 192 px derivatives were generated with `sips -Z 192`.

| Master                                                                                | Master SHA-256                                                     | Bundled SHA-256                                                    |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| [LG-01 day](https://drive.google.com/file/d/1X6i3AfGctUuZMoFmdgWFPkjFI8wYpXtP/view)   | `559481bb38fc5b068fcae980ea38725702e18f69588ec75ad542f6e2cc70c1fa` | `6d5e699ebbdb731ebd5dfbcf9ed09afa965e50d974b5e99261bea98ec6443814` |
| [LG-02 day](https://drive.google.com/file/d/1f7s8gMRSpCLQpMfbeKePf7G091-quWTi/view)   | `c1d4b8fce762374a293881d0aebb701522ff4f06fd780c336eb4e2f37aaebe90` | `d524518f64093a445b5f42c7bc6c87b0ef72228e59aca2ac8c5e967fcbfe5f14` |
| [LG-03 day](https://drive.google.com/file/d/1ks6gv-KD3auUr8_V-K2UeGqgpBhSyO8y/view)   | `0ffa2a51d674d28fbd4aacb1a72c99394ff1f2e0b628f0bbb3933b55267295d2` | `dd00250e73b4c9353723f7718207a860bf5c1edfb54634ace7fd6b492ae155e1` |
| [LG-01 night](https://drive.google.com/file/d/1arNCg5ZzkIumVhdbSCkBEhyA4ZApr1N_/view) | `b9d01b002694a027c43e32c04dbc86918154598bf78f89867c77b80cdbd6d5c4` | `6325634daf535640756f0fcfc1075b1e912e38f03b7ae3868122b9e94f5d3e96` |
| [LG-02 night](https://drive.google.com/file/d/1hmOlRxG4AmWtvNGAs04_twT7zEFK2_RD/view) | `c897197ec3ce7293dde48efa9060f4477a09e85ff87c4528bb7543fa0198a5a4` | `0548958854c97c97fbb8b118b97d3d39d0ceeeabf3b4618cd9f2ef1da5b36f2e` |
| [LG-03 night](https://drive.google.com/file/d/1ww1IauPhEfGVjCMSHEWz1eDOFXNNpsCt/view) | `40bc61c3b7e39a1924948dc8189bedd7db133243b8128e4d7ec6f8eae56077ad` | `2f10535d1bed43edf39009e2df844689fb330c6fc6173fbac9fd98ccdb595f0c` |

Provider controls use the official native Google button icon and Apple authentication button when their optional modules are available. Authentication, linking and cancellation remain in the existing provider flow. Registration and recovery retain their existing behavior.

Focused render and interaction tests cover both appearances, password visibility, recovery, registration and provider states. Dedicated iPhone 17e and Android native checks remain deferred.

## Acceptance

The original full `bp check mobile` passed with 233 Jest tests. All five CI jobs passed on `b9c9219`. The visibility control uses the approved eye artwork with a slash when the password is visible, and retains its Show/Hide accessibility labels.

After the normal-auth session was released, `bp doctor mobile` confirmed the existing iPhone 18 Pro Max build and healthy normal Metro. The Login stack header was removed and the form aligned to the safe-area top, keeping the complete form visible. The existing native build was reused without a rebuild.

- [Day](heritage-d3e/login-day.png)
- [Night](heritage-d3e/login-night.png)

The development client tool control is visible in the captures. Native interaction checks reached email and password entry, visibility toggling, recovery and registration. The system password-save prompt was dismissed without saving. Google and Apple buttons were visually inspected in both appearances. Native provider sheets and cancellation remain unverified. The local Auth Emulator accepted the seeded email/password account in the earlier verification.

The first Maestro attempts encountered selector and retained-input issues. The focused recovery and registration checks completed after dismissing the system prompt. The simulator appearance was restored after capture.
