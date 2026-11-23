import {
  isChiefAccountantPost,
  isChiefEngineerPost,
} from './staff-position.util';

describe('staff-position.util', () => {
  describe('isChiefEngineerPost', () => {
    it('matches chief engineer titles', () => {
      expect(isChiefEngineerPost('Bosh muhandis')).toBe(true);
      expect(isChiefEngineerPost('Bosh injiner')).toBe(true);
      expect(isChiefEngineerPost('Главный инженер')).toBe(true);
      expect(isChiefEngineerPost('Chief engineer')).toBe(true);
    });

    it('rejects deputies and unrelated posts', () => {
      expect(isChiefEngineerPost("Bosh muhandis o'rinbosari")).toBe(false);
      expect(isChiefEngineerPost('Bosh muhandis o\u2018rinbosari')).toBe(false);
      expect(isChiefEngineerPost('Гл.инженер')).toBe(true);
      expect(isChiefEngineerPost('Зам.гл.инженера')).toBe(false);
      expect(isChiefEngineerPost('Muhandis')).toBe(false);
      expect(isChiefEngineerPost('Bosh buxgalter')).toBe(false);
      expect(isChiefEngineerPost(null)).toBe(false);
    });
  });

  describe('isChiefAccountantPost', () => {
    it('matches chief accountant titles', () => {
      expect(isChiefAccountantPost('Bosh buxgalter')).toBe(true);
      expect(isChiefAccountantPost('Bosh hisobchi')).toBe(true);
      expect(isChiefAccountantPost('Главный бухгалтер')).toBe(true);
      expect(isChiefAccountantPost('Главбух')).toBe(true);
    });

    it('rejects deputies and unrelated posts', () => {
      expect(isChiefAccountantPost("Bosh buxgalter o'rinbosari")).toBe(false);
      expect(isChiefAccountantPost('Buxgalter')).toBe(false);
      expect(isChiefAccountantPost('Bosh muhandis')).toBe(false);
      expect(isChiefAccountantPost('')).toBe(false);
    });
  });
});
