// Кнопка «назад» на сторінках політики й умов: повертає на екран, звідки прийшов користувач.
// history.back() відновлює застосунок з пам'яті браузера майже миттєво, на відміну від повного перезавантаження за посиланням.
document.getElementById('back')?.addEventListener('click', (ev) => {
  let sameSite = false;
  try {
    sameSite = !!document.referrer && new URL(document.referrer).origin === location.origin;
  } catch {
    sameSite = false;
  }
  if (sameSite && history.length > 1) {
    ev.preventDefault();
    history.back();
  }
});
