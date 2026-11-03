import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { createScriptNitroClient } from '@/collector/script/script-nitro-client';

/** Development-only probe. Reports module availability, not network behavior. */
export function NitroNetworkProbe301() {
  const [status, setStatus] = useState('Nitro network probe loading');
  useEffect(() => {
    let available = false;
    try { createScriptNitroClient(); available = true; } catch { /* module missing */ }
    const result = JSON.stringify({ available });
    setStatus(result);
    void fetch(`http://127.0.0.1:55118/report?result=${encodeURIComponent(result)}`).catch(() => {});
  }, []);
  return <View style={{ flex: 1, paddingTop: 100 }}><Text>{status}</Text></View>;
}
