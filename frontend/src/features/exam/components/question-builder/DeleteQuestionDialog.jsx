import React from 'react';
import { Button, Dialog } from '../../../../components/ui';

const DeleteQuestionDialog = ({ question, isDeleting, onCancel, onConfirm }) => (
  <Dialog
    open={Boolean(question)}
    onClose={onCancel}
    busy={isDeleting}
    size="sm"
    title="Delete this question?"
    description="It is removed from the quiz permanently. This cannot be undone."
    footer={(
      <>
        <Button data-autofocus onClick={onCancel} disabled={isDeleting}>Cancel</Button>
        <Button variant="danger" onClick={onConfirm} loading={isDeleting}>Delete question</Button>
      </>
    )}
  >
    <p className="line-clamp-3 break-words border-l-2 border-line-2 pl-4 font-serif text-base">{question?.text}</p>
  </Dialog>
);

export default DeleteQuestionDialog;
