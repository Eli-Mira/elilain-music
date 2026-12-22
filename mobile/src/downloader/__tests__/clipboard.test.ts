import { Clipboard } from 'react-native';

import { copyText } from '../clipboard';

describe('copyText', () => {
  it('writes the exact text to the native clipboard', () => {
    const spy = jest.spyOn(Clipboard, 'setString').mockImplementation(() => undefined);

    copyText('/music/a.mp3');

    expect(spy).toHaveBeenCalledWith('/music/a.mp3');
    spy.mockRestore();
  });
});
