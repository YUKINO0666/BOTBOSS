#!/usr/bin/env bash
#
# Recreate the locally extracted Chromium libraries.
#
# This machine's account is not in the sudoers file, so
# `npx playwright install-deps` cannot run. Instead we download the required
# Ubuntu .deb packages and unpack them into ~/.tooling/syslibs — nothing is
# installed system-wide, and deleting that one directory fully reverts the
# change. See docs/DECISIONS.md D-014.
#
# Usage:  bash tools/setup-browser-libs.sh
# Needs:  ~20 MB of downloads, ~60 MB extracted, outbound HTTPS to archive.ubuntu.com
set -euo pipefail

TOOLING_DIR="${HOME}/.tooling"
SYSROOT="${TOOLING_DIR}/syslibs"
DEB_DIR="${TOOLING_DIR}/debs"
FONTS_CONF="${TOOLING_DIR}/fonts.conf"

PACKAGES=(
  # NSS / NSPR — the libraries Chromium refuses to start without.
  libnspr4 libnss3
  # GTK accessibility stack
  libatk1.0-0t64 libatk-bridge2.0-0t64 libatspi2.0-0t64 at-spi2-common
  # Graphics
  libcairo2 libpixman-1-0 libfontconfig1 libfontenc1 libgraphite2-3
  libharfbuzz0b libpango-1.0-0 libthai0 libthai-data libfribidi0
  libx11-xcb1 libxcb-render0 libxcb-shm0 libxcb-randr0 libxcb-dri3-0 \
  libxcb-present0 libxcb-sync1 libxcb-xfixes0 libxshmfence1
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libxrender1 libxi6
  # Platform services
  libgbm1 libcups2t64 libasound2t64 libasound2-data
  libavahi-client3 libavahi-common3 libavahi-common-data
  libdatrie1 libpciaccess0
  # Fonts — screenshots of text are useless without these.
  fonts-liberation fonts-noto-core fonts-noto-mono
)

echo "==> Downloading ${#PACKAGES[@]} packages into ${DEB_DIR}"
mkdir -p "${DEB_DIR}" "${SYSROOT}"
cd "${DEB_DIR}"
apt-get download "${PACKAGES[@]}"

echo "==> Extracting into ${SYSROOT} (nothing is installed system-wide)"
for deb in ./*.deb; do
  dpkg -x "${deb}" "${SYSROOT}/"
done

echo "==> Verifying Chromium can resolve its libraries"
CHROMIUM_DIR="$(ls -d "${HOME}"/.cache/ms-playwright/chromium-* 2>/dev/null | head -1 || true)"
if [ -z "${CHROMIUM_DIR}" ]; then
  echo "    Chromium not found in ~/.cache/ms-playwright — run: npx playwright install chromium" >&2
  exit 1
fi

missing=$(LD_LIBRARY_PATH="${SYSROOT}/usr/lib/x86_64-linux-gnu" \
  ldd "${CHROMIUM_DIR}/chrome-linux64/chrome" 2>/dev/null | grep -c 'not found' || true)

if [ "${missing}" != "0" ]; then
  echo "    ${missing} librar(y/ies) still unresolved:" >&2
  LD_LIBRARY_PATH="${SYSROOT}/usr/lib/x86_64-linux-gnu" \
    ldd "${CHROMIUM_DIR}/chrome-linux64/chrome" | grep 'not found' >&2
  exit 1
fi

echo "    All libraries resolved."

# ---------------------------------------------------------------------------
# fontconfig
#
# The stock /etc/fonts/fonts.conf cannot see the extracted font directory, so
# Chromium lays every glyph out at zero height: pages look blank, screenshots
# come out empty, and visibility assertions fail silently. This config makes
# the extracted fonts visible and binds Thai to a font that shapes it.
# ---------------------------------------------------------------------------
echo "==> Writing ${FONTS_CONF}"
cat > "${FONTS_CONF}" <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <dir>${SYSROOT}/usr/share/fonts</dir>
  <dir>/usr/share/fonts</dir>
  <cachedir>${HOME}/.cache/fontconfig</cachedir>

  <alias>
    <family>sans-serif</family>
    <prefer>
      <family>Noto Sans Thai</family>
      <family>Noto Sans</family>
    </prefer>
  </alias>

  <match target="pattern">
    <test name="lang" compare="contains"><string>th</string></test>
    <edit name="family" mode="prepend" binding="strong"><string>Noto Sans Thai</string></edit>
  </match>
</fontconfig>
EOF

echo "==> Done. Run: npm run doctor"