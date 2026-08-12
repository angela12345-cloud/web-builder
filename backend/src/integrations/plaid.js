// Plaid placeholder: in production use Plaid SDK to link accounts and fetch transactions.
export async function linkAccountMock(userId) {
  return { item_id: 'plaid_mock_' + userId, status: 'linked' };
}

export async function fetchTransactionsMock(itemId) {
  // Return empty set — replace with real fetch
  return [];
}

export default { linkAccountMock, fetchTransactionsMock };
