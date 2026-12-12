window.OnletterThemeModules = window.OnletterThemeModules || {};
window.OnletterThemeModules[1] = {
  photoCover: true,
  decorateArt(markup, theme, escapeHtml) {
    const coverUrl = new URL(theme.cover.image, document.baseURI).href;
    return markup.replace(
      '<div class="cover"',
      `<div class="cover" style="--theme-cover-image: url(&quot;${escapeHtml(coverUrl)}&quot;)"`,
    );
  },
  renderOpening({ theme, names, art }) {
    return `${art(theme, {
      names: names.join(" 그리고 "),
      date: theme.cover.date,
      venue: theme.cover.venue,
    })}<button class="preview-cover-upload" type="button" aria-label="배경 사진 추가"><span aria-hidden="true"></span></button><input class="preview-cover-input" type="file" accept=".jpg,.jpeg,.png,image/jpeg,image/png" aria-label="배경 사진 선택">`;
  },
  initializeOpening(page, { state, optimizeUploadedPhoto, renderPreviewContent, toast }) {
    const cover = page.querySelector(".cover");
    const input = page.querySelector(".preview-cover-input");
    if (state.coverPhoto) {
      cover.style.backgroundImage = `linear-gradient(0deg, #0009, transparent 55%), url("${state.coverPhoto}")`;
    }
    page.querySelector(".preview-cover-upload").onclick = () => input.click();
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      if (!/\.(jpe?g|png)$/i.test(file.name)) {
        toast("JPG, JPEG, PNG 형식의 이미지만 올릴 수 있어요.");
        input.value = "";
        return;
      }
      try {
        state.coverPhoto = await optimizeUploadedPhoto(file);
        renderPreviewContent();
      } catch (error) {
        console.error("Could not process the uploaded cover photo.", error);
        toast("이미지를 처리하지 못했어요. 다른 이미지 파일을 선택해 주세요.");
        input.value = "";
      }
    };
  },
};
