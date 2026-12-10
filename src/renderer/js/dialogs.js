'use strict';

/*
 * Diálogos propios con <dialog>. Electron no implementa window.prompt(),
 * así que pedimos los nombres de carpeta con un diálogo nuestro.
 */
(function () {
  // Cualquier botón con data-close cierra su diálogo.
  document.querySelectorAll('dialog [data-close]').forEach((button) => {
    button.addEventListener('click', () => button.closest('dialog').close());
  });

  // Clic fuera del contenido (en el fondo) también cierra.
  document.querySelectorAll('dialog').forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  const prompt = {
    dialog: document.getElementById('prompt-dialog'),
    form: document.getElementById('prompt-form'),
    title: document.getElementById('prompt-title'),
    input: document.getElementById('prompt-input'),
    error: document.getElementById('prompt-error'),
    submit: document.getElementById('prompt-submit'),
  };

  /**
   * Pide un texto. `onSubmit` puede lanzar un error: se muestra en el diálogo
   * sin cerrarlo, para que el usuario corrija el nombre.
   */
  function askText({ title, value = '', confirmLabel = 'Aceptar', onSubmit }) {
    return new Promise((resolve) => {
      prompt.title.textContent = title;
      prompt.submit.textContent = confirmLabel;
      prompt.input.value = value;
      prompt.error.textContent = '';
      prompt.dialog.showModal();
      prompt.input.select();

      let done = false;
      const finish = (result) => {
        if (done) return;
        done = true;
        prompt.form.removeEventListener('submit', submitHandler);
        prompt.dialog.removeEventListener('close', closeHandler);
        resolve(result);
      };

      async function submitHandler(event) {
        event.preventDefault();
        try {
          const result = await onSubmit(prompt.input.value);
          prompt.dialog.close();
          finish(result);
        } catch (error) {
          prompt.error.textContent = error.message;
          prompt.input.focus();
        }
      }

      function closeHandler() {
        finish(null);
      }

      prompt.form.addEventListener('submit', submitHandler);
      prompt.dialog.addEventListener('close', closeHandler, { once: true });
    });
  }

  window.Dialogs = { askText };
})();
