const KICKER_BIO_KEY = 'kicker-cut.bio.v1';

const Storage = {
  loadBio() {
    try {
      const raw = localStorage.getItem(KICKER_BIO_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  saveBio(bio) {
    localStorage.setItem(KICKER_BIO_KEY, JSON.stringify(bio));
  },
  clearBio() {
    localStorage.removeItem(KICKER_BIO_KEY);
  }
};
