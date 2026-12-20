import { Icon } from '../components/Icon';

/** O pedido de autorização, igual no primeiro dia e nas preferências. */
export function ConsentNote() {
  return (
    <div className="fd-consent">
      <Icon name="shield" size={28} />
      <p>
        <strong>Posso guardar as suas respostas?</strong>
        Só servem para pôr a app ao seu gosto. Pode ver, mudar ou apagar tudo quando quiser.
      </p>
    </div>
  );
}
