import { defineRelations } from 'drizzle-orm'

import { analyticsEvents } from './analytics'
import { account, invitation, member, organization, session, user } from './auth'
import { categories, products, productVariants, variantOptions } from './catalog'
import { orders } from './orders'
import { storefrontConfigs } from './storefront'

export const relations = defineRelations(
  {
    account,
    analyticsEvents,
    categories,
    invitation,
    member,
    orders,
    organization,
    products,
    productVariants,
    session,
    storefrontConfigs,
    user,
    variantOptions,
  },
  r => ({
    account: {
      user: r.one.user({
        from: r.account.userId,
        to: r.user.id,
      }),
    },
    analyticsEvents: {
      organization: r.one.organization({
        from: r.analyticsEvents.organizationId,
        to: r.organization.id,
      }),
    },
    categories: {
      products: r.many.products(),
      organization: r.one.organization({
        from: r.categories.organizationId,
        to: r.organization.id,
      }),
    },
    invitation: {
      inviter: r.one.user({
        from: r.invitation.inviterId,
        to: r.user.id,
      }),
      organization: r.one.organization({
        from: r.invitation.organizationId,
        to: r.organization.id,
      }),
    },
    member: {
      organization: r.one.organization({
        from: r.member.organizationId,
        to: r.organization.id,
      }),
      user: r.one.user({
        from: r.member.userId,
        to: r.user.id,
      }),
    },
    orders: {
      organization: r.one.organization({
        from: r.orders.organizationId,
        to: r.organization.id,
      }),
      user: r.one.user({
        from: r.orders.userId,
        to: r.user.id,
      }),
    },
    organization: {
      analyticsEvents: r.many.analyticsEvents(),
      categories: r.many.categories(),
      invitations: r.many.invitation(),
      members: r.many.member(),
      orders: r.many.orders(),
      products: r.many.products(),
      sessions: r.many.session(),
      storefrontConfigs: r.many.storefrontConfigs(),
    },
    products: {
      variants: r.many.productVariants(),
      category: r.one.categories({
        from: r.products.categoryId,
        to: r.categories.id,
      }),
      organization: r.one.organization({
        from: r.products.organizationId,
        to: r.organization.id,
      }),
    },
    productVariants: {
      options: r.many.variantOptions(),
      product: r.one.products({
        from: r.productVariants.productId,
        to: r.products.id,
      }),
    },
    session: {
      activeOrganization: r.one.organization({
        from: r.session.activeOrganizationId,
        to: r.organization.id,
      }),
      user: r.one.user({
        from: r.session.userId,
        to: r.user.id,
      }),
    },
    storefrontConfigs: {
      organization: r.one.organization({
        from: r.storefrontConfigs.organizationId,
        to: r.organization.id,
      }),
    },
    user: {
      accounts: r.many.account(),
      invitationsSent: r.many.invitation(),
      memberships: r.many.member(),
      orders: r.many.orders(),
      sessions: r.many.session(),
    },
    variantOptions: {
      variant: r.one.productVariants({
        from: r.variantOptions.variantId,
        to: r.productVariants.id,
      }),
    },
  }),
)
