# Hosting (personal AWS account 355131628103, $0/month)

| Stack | Region | What |
|---|---|---|
| `macro-tracker-edge` | us-east-1 | WAF web ACL (CloudFront-scoped ACLs must live in us-east-1) |
| `macro-tracker-site` | us-west-2 | Private S3 bucket, CloudFront + OAC, Free flat-rate plan subscription, GitHub OIDC deploy role |

Cost: the distribution and web ACL are on the CloudFront **Free flat-rate plan** ($0/month,
no overage charges; it includes S3 storage credits). Check it stays `FREE ACTIVE`:

    aws pricing-plan-manager list-subscriptions --region us-east-1 --profile roman-personal

Deploys: merging to `main` runs `.github/workflows/deploy.yml` (CI, build, `scripts/deploy-site.sh`).

Re-deploy the stacks:

    export AWS_PROFILE=roman-personal
    aws cloudformation deploy --region us-east-1 --stack-name macro-tracker-edge --template-file infra/edge-us-east-1.yaml
    ACL=$(aws cloudformation describe-stacks --region us-east-1 --stack-name macro-tracker-edge --query 'Stacks[0].Outputs[0].OutputValue' --output text)
    aws cloudformation deploy --region us-west-2 --stack-name macro-tracker-site --template-file infra/site.yaml \
      --capabilities CAPABILITY_IAM --parameter-overrides WebAclArn="$ACL"
