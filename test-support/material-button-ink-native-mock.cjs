// These screen tests exercise button actions without running native ink frames.
module.exports = {
  useSourceInkRipple: () => ({
    begin: jest.fn(),
    confirm: jest.fn(),
    cancel: jest.fn(),
    resize: jest.fn(),
    layer: null,
  }),
};
