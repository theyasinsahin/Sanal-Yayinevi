import { gql } from '@apollo/client';

const GRANT_FIELDS = gql`
  fragment ComplimentaryGrantFields on ComplimentaryGrant {
    id plan startsAt endsAt reason revokedAt status
    user { id username fullName }
    grantedBy { id username }
  }
`;

export const COMPLIMENTARY_GRANTS = gql`
  ${GRANT_FIELDS}
  query ComplimentaryGrants($page: Int!) {
    complimentaryGrants(page: $page) {
      items { ...ComplimentaryGrantFields }
      total page totalPages
    }
  }
`;

export const GRANT_COMPLIMENTARY = gql`
  ${GRANT_FIELDS}
  mutation GrantComplimentary($username: String!, $plan: PackageCode!, $days: Int!, $reason: String!) {
    grantComplimentary(username: $username, plan: $plan, days: $days, reason: $reason) { ...ComplimentaryGrantFields }
  }
`;

export const REVOKE_COMPLIMENTARY = gql`
  ${GRANT_FIELDS}
  mutation RevokeComplimentary($id: ID!, $reason: String!) {
    revokeComplimentary(id: $id, reason: $reason) { ...ComplimentaryGrantFields }
  }
`;

export const SUBSCRIPTION_ISSUES = gql`
  query SubscriptionIssues {
    subscriptionIssues {
      total
      checkouts { id plan period amountMinor problem providerSubscription createdAt }
      cancellations { id plan providerSubscription error updatedAt }
    }
  }
`;

export const CLOSE_SUBSCRIPTION_ISSUE = gql`
  mutation CloseSubscriptionIssue($id: ID!, $reason: String!) { closeSubscriptionIssue(id: $id, reason: $reason) }
`;

export const FOOTER_FEATURES = gql`
  query FooterFeatures { appFeatures { subscriptions packagePreview roadmap } }
`;

export const PACKAGES = gql`
  query Packages {
    appFeatures { packagePreview }
    plans { code name monthlyMinor yearlyMinor studentMonthlyMinor trialDays entitlements onSale }
  }
`;

export const MY_PACKAGE_STATE = gql`
  query MyPackageState {
    availableTrials
    mySubscriptions { id plan open status }
  }
`;

export const CHECKOUT_DETAILS = gql`
  query CheckoutDetails {
    plans { code name monthlyMinor yearlyMinor studentMonthlyMinor trialDays onSale }
    purchaseDocuments { type version title body }
    availableTrials
    myStudentStatus { verified expiresAt }
    me { id birthDateNeeded }
  }
`;

const PACKAGE_SUBSCRIPTION_FIELDS = gql`
  fragment PackageSubscriptionFields on PackageSubscription {
    id plan period variant priceMinor status open currentPeriodEnd trialEndsAt creditDays renewsAt renewalMinor studentUntil accessEndsAt canRetryPayment
  }
`;

export const MY_SUBSCRIPTIONS = gql`
  ${PACKAGE_SUBSCRIPTION_FIELDS}
  query MySubscriptions {
    mySubscriptions { ...PackageSubscriptionFields events { id type amountMinor periodEnd at } }
    myComplimentaryPackages { id plan endsAt }
  }
`;

export const START_SUBSCRIPTION = gql`
  mutation StartSubscription($plan: PackageCode!, $period: PackagePeriod!, $variant: PriceVariant, $consents: [ConsentInput!]!, $invoice: InvoiceInput!) {
    startSubscription(plan: $plan, period: $period, variant: $variant, consents: $consents, invoice: $invoice) { url }
  }
`;

export const RESUME_SUBSCRIPTION = gql`
  mutation ResumeSubscription($id: ID!, $consents: [ConsentInput!]!, $invoice: InvoiceInput!) {
    resumeSubscription(id: $id, consents: $consents, invoice: $invoice) { url }
  }
`;

export const CANCEL_SUBSCRIPTION = gql`
  ${PACKAGE_SUBSCRIPTION_FIELDS}
  mutation CancelSubscription($id: ID!) { cancelSubscription(id: $id) { ...PackageSubscriptionFields } }
`;

export const RETRY_SUBSCRIPTION_PAYMENT = gql`
  ${PACKAGE_SUBSCRIPTION_FIELDS}
  mutation RetrySubscriptionPayment($id: ID!) { retrySubscriptionPayment(id: $id) { ...PackageSubscriptionFields } }
`;

export const REQUEST_STUDENT_CODE = gql`
  mutation RequestStudentCode($schoolEmail: String!) { requestStudentCode(schoolEmail: $schoolEmail) }
`;

export const CONFIRM_STUDENT_CODE = gql`
  mutation ConfirmStudentCode($code: String!) { confirmStudentCode(code: $code) { verified expiresAt } }
`;
