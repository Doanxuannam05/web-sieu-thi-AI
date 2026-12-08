import React from 'react';
import { useApp } from '../context/AppContext';
import { CustomerAuthScreen } from './CustomerAuthScreen';
import { InternalAuthScreen } from './InternalAuthScreen';

interface AuthScreenProps {
  embedded?: boolean;
  onClose?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  embedded = false,
  onClose,
}) => {
  const { authPortalMode, setAuthPortalMode } = useApp();

  if (authPortalMode === 'internal') {
    return (
      <InternalAuthScreen
        embedded={embedded}
        onClose={onClose}
        onSwitchToCustomer={() => setAuthPortalMode('customer')}
      />
    );
  }

  return (
    <CustomerAuthScreen
      embedded={embedded}
      onClose={onClose}
      onSwitchToInternal={() => setAuthPortalMode('internal')}
    />
  );
};
