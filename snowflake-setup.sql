-- =============================================================================
-- Snowflake Security Integration for OBO Flow with Entra ID
-- =============================================================================
-- Replace the placeholder values before running:
--   <TENANT_ID>                      - Your Entra tenant ID
--   <SNOWFLAKE_APPLICATION_ID_URI>   - The Application ID URI from Entra App Registration A
-- =============================================================================

USE ROLE ACCOUNTADMIN;

-- External OAuth integration for OBO token exchange
CREATE OR REPLACE SECURITY INTEGRATION entra_obo_cortex
  TYPE = EXTERNAL_OAUTH
  ENABLED = TRUE
  EXTERNAL_OAUTH_TYPE = AZURE
  EXTERNAL_OAUTH_ISSUER = 'https://sts.windows.net/<TENANT_ID>/'
  EXTERNAL_OAUTH_JWS_KEYS_URL = 'https://login.microsoftonline.com/<TENANT_ID>/discovery/v2.0/keys'
  EXTERNAL_OAUTH_AUDIENCE_LIST = ('<SNOWFLAKE_APPLICATION_ID_URI>')
  EXTERNAL_OAUTH_TOKEN_USER_MAPPING_CLAIM = ('upn', 'email')
  EXTERNAL_OAUTH_SNOWFLAKE_USER_MAPPING_ATTRIBUTE = 'login_name'
  EXTERNAL_OAUTH_ANY_ROLE_MODE = 'ENABLE';

-- Verify the integration
DESC SECURITY INTEGRATION entra_obo_cortex;

-- =============================================================================
-- Ensure Snowflake users have LOGIN_NAME matching their Entra UPN/email
-- =============================================================================
-- Example: If Entra sends upn = "jdoe@contoso.com", the Snowflake user must match:
--
--   ALTER USER JDOE SET LOGIN_NAME = 'jdoe@contoso.com';
--   ALTER USER JDOE SET EMAIL = 'jdoe@contoso.com';

-- =============================================================================
-- Grant privileges for the Cortex Agent (same as quickstart)
-- =============================================================================

GRANT USAGE ON DATABASE SALES_INTELLIGENCE TO ROLE PUBLIC;
GRANT DATABASE ROLE SNOWFLAKE.CORTEX_AGENT_USER TO ROLE PUBLIC;
GRANT USAGE ON ALL SCHEMAS IN DATABASE SALES_INTELLIGENCE TO ROLE PUBLIC;
GRANT SELECT ON SALES_INTELLIGENCE.DATA.SALES_METRICS TO ROLE PUBLIC;
GRANT USAGE ON CORTEX SEARCH SERVICE SALES_INTELLIGENCE.DATA.SALES_CONVERSATION_SEARCH TO ROLE PUBLIC;
GRANT SELECT ON ALL SEMANTIC VIEWS IN DATABASE SALES_INTELLIGENCE TO ROLE PUBLIC;
GRANT USAGE ON WAREHOUSE SALES_INTELLIGENCE_WH TO ROLE PUBLIC;
