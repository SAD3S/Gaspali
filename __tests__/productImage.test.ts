import { chooseImage, isOffImage } from '@/domain/productImage';

const off = 'https://images.openfoodfacts.org/images/products/301/762/042/2003/front_fr.3.200.jpg';
const own = 'file:///data/user/0/app/files/photos/abc.jpg';
const none = new Set<string>();

describe('photo affichée', () => {
  it('reconnaît les photos Open Food Facts', () => {
    expect(isOffImage(off)).toBe(true);
    expect(isOffImage('https://static.openfoodfacts.org/x.jpg')).toBe(true);
    expect(isOffImage(own)).toBe(false);
    expect(isOffImage('https://evil.example/openfoodfacts.org/x.jpg')).toBe(false);
    expect(isOffImage(null)).toBe(false);
  });

  it('ta photo passe toujours, option active ou non', () => {
    expect(chooseImage(own, true, none)).toBe(own);
    expect(chooseImage(own, false, none)).toBe(own);
  });

  it('la photo du code-barres suit l’option', () => {
    expect(chooseImage(off, true, none)).toBe(off);
    expect(chooseImage(off, false, none)).toBeNull();
  });

  it('sans photo sûre, rien : l’app montre l’icône du rayon', () => {
    expect(chooseImage(null, true, none)).toBeNull();
    expect(chooseImage(own, true, new Set([own]))).toBeNull();
  });
});
