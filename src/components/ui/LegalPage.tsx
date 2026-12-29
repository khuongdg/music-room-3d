import { useState } from 'react';
import { navigateApp } from '../../App';

interface LegalPageProps {
  page: 'privacy' | 'terms';
}

export function LegalPage({ page }: LegalPageProps) {
  const [lang, setLang] = useState<'en' | 'vi'>('en');
  const isPrivacy = page === 'privacy';
  const isVi = lang === 'vi';

  return (
    <div className="fixed inset-0 z-50 flex touch-auto flex-col overflow-hidden bg-[radial-gradient(circle_at_top,#231914_0%,#0b0c16_65%)] px-4 py-6 text-[#f5e9d7] sm:px-5 sm:py-8">
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col">
        <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateApp('/');
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/25 bg-[#201814]/85 px-3.5 py-2 text-sm font-semibold text-amber-400 transition hover:bg-amber-400/15"
          >
            {isVi
              ? '← Quay lại Cozy Vinyl Music Room 3D'
              : '← Back to Cozy Vinyl Music Room 3D'}
          </a>
          <div className="flex items-center gap-3 text-xs sm:gap-4">
            <a
              href="/privacy"
              onClick={(e) => {
                e.preventDefault();
                navigateApp('/privacy');
              }}
              className={`transition hover:text-amber-200 hover:underline ${
                isPrivacy ? 'font-semibold text-amber-300' : 'text-amber-100/70'
              }`}
            >
              {isVi ? 'Chính sách bảo mật' : 'Privacy Policy'}
            </a>
            <a
              href="/terms"
              onClick={(e) => {
                e.preventDefault();
                navigateApp('/terms');
              }}
              className={`transition hover:text-amber-200 hover:underline ${
                !isPrivacy ? 'font-semibold text-amber-300' : 'text-amber-100/70'
              }`}
            >
              {isVi ? 'Điều khoản sử dụng' : 'Terms of Service'}
            </a>

            {/* Language Switcher EN / VI */}
            <div className="inline-flex items-center rounded-xl border border-amber-200/20 bg-black/35 p-0.5">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  !isVi
                    ? 'bg-amber-400 text-[#201814]'
                    : 'text-amber-100/65 hover:text-amber-50'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('vi')}
                className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  isVi
                    ? 'bg-amber-400 text-[#201814]'
                    : 'text-amber-100/65 hover:text-amber-50'
                }`}
              >
                VI
              </button>
            </div>
          </div>
        </div>

        <article className="min-h-0 flex-1 overflow-y-auto rounded-3xl border border-amber-200/15 bg-[#201814]/90 p-6 shadow-2xl [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:p-9">
          {isPrivacy ? (
            isVi ? (
              <>
                <h1 className="mb-2 text-2xl font-bold text-amber-100 sm:text-3xl">
                  Chính sách bảo mật
                </h1>
                <p className="mb-6 text-xs text-amber-100/60">
                  Cập nhật lần cuối: 29/12/2026 &middot; Cozy Vinyl Music Room 3D
                  (<code>https://music-room-3d.vercel.app</code>)
                </p>

                <p className="mb-4 text-sm leading-relaxed text-amber-50/85">
                  Cozy Vinyl Music Room 3D (&ldquo;Ứng dụng&rdquo;) là không gian
                  phòng nghe nhạc 3D tương tác trực tuyến. Chính sách bảo mật này
                  giải thích cách chúng tôi truy cập, sử dụng, lưu trữ và bảo vệ
                  thông tin khi bạn sử dụng Ứng dụng, bao gồm việc tích hợp{' '}
                  <strong>YouTube API Services</strong>, Đăng nhập Google và
                  Spotify Web Playback SDK.
                </p>

                <div className="my-5 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-50/90">
                  <strong>Công bố sử dụng YouTube API Services:</strong> Ứng
                  dụng sử dụng <strong>YouTube API Services</strong> để tìm kiếm
                  video âm nhạc và phát trực tiếp thông qua trình phát nhúng
                  chính thức của YouTube (YouTube IFrame Player). Khi sử dụng
                  tính năng tìm kiếm và phát nhạc YouTube, bạn đồng ý tuân thủ{' '}
                  <a
                    href="https://www.youtube.com/t/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 underline"
                  >
                    Điều khoản dịch vụ của YouTube
                  </a>{' '}
                  và{' '}
                  <a
                    href="https://www.google.com/policies/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 underline"
                  >
                    Chính sách bảo mật của Google
                  </a>
                  .
                </div>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  1. Thông tin chúng tôi truy cập và sử dụng
                </h2>
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-amber-50/85">
                  <li>
                    <strong>
                      YouTube API Services (YouTube Data API v3 &amp; IFrame
                      Player):
                    </strong>{' '}
                    Chúng tôi gửi từ khoá tìm kiếm bạn nhập tới YouTube Data API
                    v3 để hiển thị thông tin công khai của video âm nhạc (tiêu
                    đề, tên kênh, ảnh bìa, ID video) và phát trực tiếp qua trình
                    phát nhúng chính thức của YouTube. Ứng dụng{' '}
                    <strong>không</strong> yêu cầu đăng nhập tài khoản YouTube,{' '}
                    <strong>không</strong> tải xuống hay lưu trữ lại luồng âm
                    thanh/video, và <strong>không</strong> chỉnh sửa giao diện
                    hay thương hiệu trình phát YouTube.
                  </li>
                  <li>
                    <strong>
                      Đăng nhập Google &amp; Đồng bộ đám mây tuỳ chọn (Firebase):
                    </strong>{' '}
                    Việc đăng nhập Google hoàn toàn không bắt buộc. Nếu bạn chọn
                    đăng nhập, chúng tôi chỉ truy cập thông tin hồ sơ cơ bản
                    (UID, tên hiển thị, email và ảnh đại diện) nhằm xác thực tài
                    khoản và đồng bộ Playlist, lịch sử nghe nhạc, tìm kiếm gần
                    đây giữa các thiết bị qua Google Cloud Firestore.
                  </li>
                  <li>
                    <strong>Kết nối Spotify tuỳ chọn:</strong> Nếu bạn chọn kết
                    nối tài khoản Spotify Premium qua Spotify OAuth 2.0 PKCE,
                    token truy cập chỉ được dùng để tìm kiếm và phát nhạc qua
                    Spotify Web Playback SDK chính thức.
                  </li>
                </ul>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  2. Lưu trữ cục bộ &amp; Lưu trữ dữ liệu
                </h2>
                <p className="text-sm leading-relaxed text-amber-50/85">
                  Khi sử dụng Ứng dụng mà không đăng nhập, Playlist, lịch sử
                  nghe và tìm kiếm gần đây của bạn được lưu hoàn toàn cục bộ
                  trong <code>localStorage</code> của trình duyệt. Khi đăng nhập
                  Google, dữ liệu này được lưu trong tài liệu Firestore riêng tư
                  của bạn (<code>users/{'{uid}'}</code>) và chỉ tài khoản của
                  chính bạn mới có quyền đọc/ghi.
                </p>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  3. Chia sẻ dữ liệu &amp; Bên thứ ba
                </h2>
                <p className="mb-2 text-sm leading-relaxed text-amber-50/85">
                  Chúng tôi <strong>không</strong> bán, cho thuê hay chia sẻ dữ
                  liệu cá nhân của bạn cho bất kỳ bên quảng cáo nào. Ứng dụng
                  chỉ giao tiếp với các API chính thức cần thiết:
                </p>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-amber-50/85">
                  <li>
                    Google &amp; YouTube API Services (
                    <a
                      href="https://www.google.com/policies/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-400 underline"
                    >
                      Chính sách bảo mật của Google
                    </a>
                    )
                  </li>
                  <li>
                    Google Firebase Authentication &amp; Cloud Firestore (đồng
                    bộ tuỳ chọn)
                  </li>
                  <li>
                    Spotify Web API &amp; Web Playback SDK (phát nhạc Spotify
                    tuỳ chọn)
                  </li>
                </ul>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  4. Thu hồi quyền truy cập &amp; Xoá dữ liệu
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-amber-50/85">
                  <li>
                    Bạn có thể xoá lịch sử nghe, tìm kiếm gần đây hoặc Playlist
                    bất cứ lúc nào ngay trong Ứng dụng.
                  </li>
                  <li>
                    Khi đăng xuất Google, toàn bộ dữ liệu phiên đồng bộ sẽ được
                    xoá ngay khỏi trình duyệt hiện tại.
                  </li>
                  <li>
                    Bạn có thể thu hồi quyền truy cập tài khoản Google của Ứng
                    dụng bất cứ lúc nào tại{' '}
                    <a
                      href="https://security.google.com/settings/security/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-400 underline"
                    >
                      Trang cài đặt bảo mật Google
                    </a>
                    .
                  </li>
                </ul>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  5. Liên hệ
                </h2>
                <p className="text-sm leading-relaxed text-amber-50/85">
                  Nếu bạn có câu hỏi về Chính sách bảo mật này hoặc muốn yêu cầu
                  xoá vĩnh viễn dữ liệu đám mây, vui lòng liên hệ qua email{' '}
                  <a
                    href="mailto:khuongdn04@gmail.com"
                    className="text-amber-400 underline"
                  >
                    khuongdn04@gmail.com
                  </a>
                  .
                </p>
              </>
            ) : (
              <>
                <h1 className="mb-2 text-2xl font-bold text-amber-100 sm:text-3xl">
                  Privacy Policy
                </h1>
                <p className="mb-6 text-xs text-amber-100/60">
                  Last updated: December 29, 2026 &middot; Cozy Vinyl Music Room
                  3D (<code>https://music-room-3d.vercel.app</code>)
                </p>

                <p className="mb-4 text-sm leading-relaxed text-amber-50/85">
                  Cozy Vinyl Music Room 3D (&ldquo;the Application&rdquo;) is an
                  interactive 3D virtual music listening room. This Privacy
                  Policy explains how we access, use, store, and protect
                  information when you use the Application, including our use of{' '}
                  <strong>YouTube API Services</strong>, Google Sign-In, and
                  Spotify Web Playback SDK.
                </p>

                <div className="my-5 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-50/90">
                  <strong>YouTube API Services Disclosure:</strong> This
                  Application uses <strong>YouTube API Services</strong> to
                  search for music videos and play them via the official YouTube
                  IFrame Player. By using our YouTube search and playback
                  features, you agree to be bound by the{' '}
                  <a
                    href="https://www.youtube.com/t/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 underline"
                  >
                    YouTube Terms of Service
                  </a>{' '}
                  and acknowledge the{' '}
                  <a
                    href="https://www.google.com/policies/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-400 underline"
                  >
                    Google Privacy Policy
                  </a>
                  .
                </div>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  1. Information We Access and Use
                </h2>
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-amber-50/85">
                  <li>
                    <strong>
                      YouTube API Services (YouTube Data API v3 &amp; IFrame
                      Player):
                    </strong>{' '}
                    We send user-entered search queries to the YouTube Data API
                    v3 to display public music video metadata (title, channel
                    name, thumbnail, and video ID) and play audio/video directly
                    through YouTube&apos;s official embedded player. We do{' '}
                    <strong>not</strong> require your YouTube account
                    credentials, do <strong>not</strong> download or re-host
                    YouTube media streams, and do <strong>not</strong> modify
                    YouTube playback controls or branding.
                  </li>
                  <li>
                    <strong>
                      Optional Google Sign-In &amp; Cloud Sync (Firebase):
                    </strong>{' '}
                    Signing in with Google is completely optional. If you choose
                    to sign in, we access your basic Google profile information
                    (user ID, display name, email address, and profile photo)
                    solely to authenticate your account and sync your custom
                    playlists, listening history, and recent searches across
                    your devices via Google Cloud Firestore.
                  </li>
                  <li>
                    <strong>Optional Spotify Connection:</strong> If you choose
                    to connect a Spotify Premium account via Spotify OAuth 2.0
                    PKCE, your access and refresh tokens are used strictly to
                    search tracks and stream music through the official Spotify
                    Web Playback SDK.
                  </li>
                </ul>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  2. Local Storage &amp; Data Storage
                </h2>
                <p className="text-sm leading-relaxed text-amber-50/85">
                  When you use the Application without signing in, your
                  playlists, listening history, and recent searches are stored
                  locally in your browser&apos;s <code>localStorage</code> and
                  are never transmitted to any third-party advertising server.
                  When signed in with Google, this data is securely stored in
                  your private Firestore document (<code>users/{'{uid}'}</code>
                  ), accessible only to your authenticated account.
                </p>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  3. Data Sharing &amp; Third Parties
                </h2>
                <p className="mb-2 text-sm leading-relaxed text-amber-50/85">
                  We do <strong>not</strong> sell, rent, or trade your personal
                  information to third parties. The Application only
                  communicates with the official APIs necessary to deliver its
                  features:
                </p>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-amber-50/85">
                  <li>
                    Google &amp; YouTube API Services (
                    <a
                      href="https://www.google.com/policies/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-400 underline"
                    >
                      Google Privacy Policy
                    </a>
                    )
                  </li>
                  <li>
                    Google Firebase Authentication &amp; Cloud Firestore (for
                    optional cross-device sync)
                  </li>
                  <li>
                    Spotify Web API &amp; Web Playback SDK (for optional Spotify
                    playback)
                  </li>
                </ul>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  4. Revoking Access &amp; Deleting Your Data
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-amber-50/85">
                  <li>
                    You can clear your listening history, recent searches, or
                    playlists at any time directly inside the Application.
                  </li>
                  <li>
                    Logging out of Google immediately clears synced session data
                    from your browser&apos;s local storage.
                  </li>
                  <li>
                    You can revoke this Application&apos;s access to your Google
                    account at any time via the{' '}
                    <a
                      href="https://security.google.com/settings/security/permissions"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-400 underline"
                    >
                      Google Security Settings page
                    </a>
                    .
                  </li>
                </ul>

                <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                  5. Contact
                </h2>
                <p className="text-sm leading-relaxed text-amber-50/85">
                  If you have any questions about this Privacy Policy or wish to
                  request permanent deletion of your synced cloud data, please
                  contact the developer at{' '}
                  <a
                    href="mailto:khuongdn04@gmail.com"
                    className="text-amber-400 underline"
                  >
                    khuongdn04@gmail.com
                  </a>
                  .
                </p>
              </>
            )
          ) : isVi ? (
            <>
              <h1 className="mb-2 text-2xl font-bold text-amber-100 sm:text-3xl">
                Điều khoản sử dụng
              </h1>
              <p className="mb-6 text-xs text-amber-100/60">
                Cập nhật lần cuối: 29/12/2026 &middot; Cozy Vinyl Music Room 3D
                (<code>https://music-room-3d.vercel.app</code>)
              </p>

              <p className="mb-4 text-sm leading-relaxed text-amber-50/85">
                Khi truy cập hoặc sử dụng Cozy Vinyl Music Room 3D (&ldquo;Ứng
                dụng&rdquo;), bạn đồng ý tuân thủ các Điều khoản sử dụng này.
              </p>

              <div className="my-5 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-50/90">
                <strong>Điều khoản dịch vụ YouTube:</strong> Ứng dụng sử dụng
                YouTube API Services. Khi sử dụng Ứng dụng, bạn đồng ý chịu sự
                ràng buộc của{' '}
                <a
                  href="https://www.youtube.com/t/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-400 underline"
                >
                  Điều khoản dịch vụ của YouTube
                </a>
                .
              </div>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                1. Phạm vi sử dụng
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                Cozy Vinyl Music Room 3D được cung cấp cho mục đích giải trí cá
                nhân, phi thương mại. Bạn có thể trải nghiệm phòng nghe nhạc 3D,
                tìm kiếm và phát nhạc qua các trình phát nhúng chính thức
                (YouTube IFrame Player và Spotify Web Playback SDK) và quản lý
                danh sách phát cá nhân.
              </p>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                2. Nội dung &amp; Dịch vụ bên thứ ba
              </h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-amber-50/85">
                <li>
                  Toàn bộ video âm nhạc, luồng âm thanh, ảnh bìa và siêu dữ liệu
                  thuộc quyền sở hữu trí tuệ của các chủ sở hữu bản quyền tương
                  ứng, YouTube và Spotify.
                </li>
                <li>
                  Ứng dụng không lưu trữ, tải xuống hay phân phối lại bất kỳ tệp
                  âm thanh/video có bản quyền nào. Mọi quá trình phát nhạc đều
                  diễn ra trực tiếp qua trình phát chính thức của bên thứ ba.
                </li>
              </ul>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                3. Quyền riêng tư
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                Việc sử dụng Ứng dụng cũng tuân theo{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateApp('/privacy');
                  }}
                  className="text-amber-400 underline"
                >
                  Chính sách bảo mật
                </a>{' '}
                của chúng tôi và{' '}
                <a
                  href="https://www.google.com/policies/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-400 underline"
                >
                  Chính sách bảo mật của Google
                </a>
                .
              </p>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                4. Miễn trừ trách nhiệm
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                Ứng dụng được cung cấp theo nguyên trạng (&ldquo;as is&rdquo;).
                Tính khả dụng của chức năng tìm kiếm và phát nhạc phụ thuộc vào
                các API bên thứ ba (YouTube Data API v3, Spotify Web API và
                Firebase).
              </p>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                5. Liên hệ
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                Mọi thắc mắc liên quan đến Điều khoản sử dụng, vui lòng liên hệ
                qua email{' '}
                <a
                  href="mailto:khuongdn04@gmail.com"
                  className="text-amber-400 underline"
                >
                  khuongdn04@gmail.com
                </a>
                .
              </p>
            </>
          ) : (
            <>
              <h1 className="mb-2 text-2xl font-bold text-amber-100 sm:text-3xl">
                Terms of Service
              </h1>
              <p className="mb-6 text-xs text-amber-100/60">
                Last updated: December 29, 2026 &middot; Cozy Vinyl Music Room
                3D (<code>https://music-room-3d.vercel.app</code>)
              </p>

              <p className="mb-4 text-sm leading-relaxed text-amber-50/85">
                By accessing or using Cozy Vinyl Music Room 3D (&ldquo;the
                Application&rdquo;), you agree to these Terms of Service.
              </p>

              <div className="my-5 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-50/90">
                <strong>YouTube Terms of Service:</strong> This Application uses
                YouTube API Services. By using this Application, you expressly
                agree to be bound by the{' '}
                <a
                  href="https://www.youtube.com/t/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-400 underline"
                >
                  YouTube Terms of Service
                </a>
                .
              </div>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                1. Use of the Service
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                Cozy Vinyl Music Room 3D is provided for personal,
                non-commercial entertainment. You may browse the 3D room, search
                and stream music via official embedded players (YouTube IFrame
                Player and Spotify Web Playback SDK), and organize personal
                playlists.
              </p>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                2. Third-Party Content &amp; Services
              </h2>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-amber-50/85">
                <li>
                  All music videos, audio streams, thumbnails, and metadata
                  remain the intellectual property of their respective copyright
                  holders, YouTube, and Spotify.
                </li>
                <li>
                  The Application does not host, download, rip, or redistribute
                  any copyrighted audio or video files. All playback occurs
                  directly through official third-party embedded players.
                </li>
              </ul>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                3. Privacy
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                Your use of the Application is also governed by our{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateApp('/privacy');
                  }}
                  className="text-amber-400 underline"
                >
                  Privacy Policy
                </a>{' '}
                and the{' '}
                <a
                  href="https://www.google.com/policies/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-amber-400 underline"
                >
                  Google Privacy Policy
                </a>
                .
              </p>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                4. Disclaimer
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                The Application is provided &ldquo;as is&rdquo; without
                warranties of any kind. Availability of search and playback
                features depends on third-party APIs (YouTube Data API v3,
                Spotify Web API, and Firebase).
              </p>

              <h2 className="mt-6 mb-2 text-base font-semibold text-amber-300">
                5. Contact
              </h2>
              <p className="text-sm leading-relaxed text-amber-50/85">
                For questions regarding these Terms, please contact the
                developer at{' '}
                <a
                  href="mailto:khuongdn04@gmail.com"
                  className="text-amber-400 underline"
                >
                  khuongdn04@gmail.com
                </a>
                .
              </p>
            </>
          )}
        </article>
      </div>
    </div>
  );
}
