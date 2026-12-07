import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { HELP_BASE_URL, HELP_SECTIONS } from "../data/helpCenterTopics.js";

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  return null;
};

export default function HelpCenter() {
  return (
    <s-page heading="Help Center">
      <ui-title-bar title="Help Center"></ui-title-bar>
      <s-stack direction="block" gap="base">
        <s-box padding="base" background="info" borderRadius="base">
          <s-paragraph>
            Find guides for filters, search, merchandising, analytics and theme setup. Each topic opens the full article.
          </s-paragraph>
        </s-box>

        {HELP_SECTIONS.map((section) => (
          <s-section key={section.title} heading={section.title}>
            <s-stack direction="block" gap="base">
              {section.topics.map((topic) => (
                <s-box key={topic.path} padding="base" borderWidth="base" borderRadius="base" background="subdued">
                  <s-stack direction="block" gap="small">
                    <s-text variant="headingSm" fontWeight="bold">
                      {topic.title}
                    </s-text>
                    <s-paragraph>{topic.summary}</s-paragraph>
                    <s-link href={`${HELP_BASE_URL}${topic.path}`} target="_blank">
                      Read the article
                    </s-link>
                  </s-stack>
                </s-box>
              ))}
            </s-stack>
          </s-section>
        ))}
      </s-stack>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
